import "server-only";
import type { Types } from "mongoose";
import { connectDb } from "@/lib/db";
import { ApiError } from "@/lib/errors";
import { toObjectId } from "@/lib/ids";
import { DAILY_KEY, MailError, ProviderLimitError, sendMail } from "@/lib/mailer";
import { DAY, HOUR, RateLimit, reserve } from "@/lib/rate-limit";
import { emailConfig } from "@/lib/env";
import { decryptToken } from "@/lib/tokens";
import { Event } from "@/modules/events/model";
import { Guest } from "@/modules/guests/model";
import { Rsvp } from "@/modules/rsvp/model";
import { isRsvpOpen } from "@/modules/rsvp/service";
import { Wedding } from "@/modules/weddings/model";
import { findAudience, resolveEventIds } from "./audience";
import { CUTOFF_PASSED } from "./format";
import type { PauseReason } from "./kinds";
import { InvitationSend, type SendAttrs, type SendKind } from "./model";
import type { StartSendInput } from "./schema";
import { type EmailEvent, renderInvitationEmail, type RenderedEmail } from "./templates";
import { inviteLink } from "./token";

// Batched sending of invitations and reminders. The browser calls `nextBatch` in a loop; every
// piece of progress lives in the database, so a closed tab, a second member or the next day can
// carry on. See "Sending invitations in batches" in docs/system-design.md.
//
// Logging: ids and counts only. Never write an email address, a name, a token or a link, and
// never an SMTP error's message (it can quote the address).

/** Emails sent per call to `nextBatch` (docs: 20). */
export const BATCH_SIZE = 20;
/** How long one batch may hold the send. Renewed before and after every email. */
export const LOCK_MS = 60_000;
/** Test emails per wedding per hour (they use the shared daily budget). */
const TESTS_PER_HOUR = 10;

const ACTIVE = ["in_progress", "paused_daily_limit"] as const;

type SendDoc = SendAttrs & { _id: Types.ObjectId; createdAt?: Date };

export type SendView = {
  id: string;
  kind: SendKind;
  status: SendAttrs["status"];
  eventIds: string[];
  total: number;
  sent: number;
  failed: number;
  createdAt?: string;
  completedAt?: string;
  /** While paused: our own daily cap, or the email provider's allowance. */
  pauseReason?: PauseReason;
};

const toView = (s: SendDoc): SendView => ({
  id: String(s._id),
  kind: s.kind,
  status: s.status,
  eventIds: s.eventIds.map(String),
  total: s.guestIds.length,
  sent: s.sentGuestIds.length,
  failed: s.failedGuestIds.length,
  ...(s.createdAt ? { createdAt: s.createdAt.toISOString() } : {}),
  ...(s.completedAt ? { completedAt: s.completedAt.toISOString() } : {}),
  ...(s.status === "paused_daily_limit" ? { pauseReason: s.pauseReason ?? "daily_cap" } : {}),
});

// ---- the daily cap ----

export type Quota = {
  cap: number;
  usedLast24h: number;
  remainingToday: number;
  /**
   * When a place opens again: the moment the oldest email still counted leaves the 24-hour window.
   * Null while there is room. Worked out from the hits we already record, never a fixed time.
   */
  resumeAt: string | null;
  /** While EMAIL_DEV_REDIRECT is in effect (never in production): every email goes here. */
  devRedirect?: string;
};

/** Emails the app sent in the last 24 hours (every kind), against the daily cap. */
export async function getQuota(): Promise<Quota> {
  await connectDb();
  const { dailyCap: cap, devRedirect } = emailConfig();
  const hits = await RateLimit.find({
    key: DAILY_KEY,
    createdAt: { $gte: new Date(Date.now() - DAY) },
  })
    .sort({ createdAt: 1 })
    .select("createdAt")
    .lean();
  const usedLast24h = hits.length;
  // At or over the cap, a place opens when the hit that is `cap` places from the newest ages out.
  const blocking = usedLast24h >= cap ? hits[usedLast24h - cap] : undefined;
  return {
    cap,
    usedLast24h,
    remainingToday: Math.max(0, cap - usedLast24h),
    resumeAt: blocking
      ? new Date((blocking.createdAt as Date).getTime() + DAY).toISOString()
      : null,
    ...(devRedirect ? { devRedirect } : {}),
  };
}

/**
 * The quota, or null when the email settings are missing or wrong, so a page can still show
 * everything else. The log names the variable, never its value.
 */
export async function getQuotaIfConfigured(): Promise<Quota | null> {
  try {
    emailConfig();
  } catch (err) {
    console.error("[invitations] email is not set up:", (err as Error).message);
    return null;
  }
  return getQuota();
}

// ---- the RSVP cut-off ----

async function repliesOpen(wid: Types.ObjectId): Promise<boolean> {
  const w = await Wedding.findById(wid).select("rsvpCutoffDate").lean();
  return !w || isRsvpOpen(w.rsvpCutoffDate);
}

/** What carrying on or retrying a send answers once guests can no longer reply. */
const cutoffPassed = () =>
  new ApiError("VALIDATION_FAILED", CUTOFF_PASSED, { fields: { cutoff: CUTOFF_PASSED } });

// ---- building one guest's email ----

type WeddingForEmail = {
  brideName: string;
  groomName: string;
  weddingDate: string;
  slug: string;
  rsvpCutoffDate?: string | null;
};

function emailFor(
  kind: SendKind,
  wedding: WeddingForEmail,
  guest: { name: string; inviteTokenEnc: string },
  events: EmailEvent[],
): RenderedEmail {
  return renderInvitationEmail({
    kind,
    brideName: wedding.brideName,
    groomName: wedding.groomName,
    weddingDate: wedding.weddingDate,
    guestName: guest.name,
    ...(wedding.rsvpCutoffDate ? { replyBy: wedding.rsvpCutoffDate } : {}),
    events,
    // No website link until the wedding website exists (Phase 7): an email cannot be corrected
    // once sent. Phase 7 adds `websiteUrl` here, for published weddings only.
    inviteUrl: inviteLink(decryptToken(guest.inviteTokenEnc)),
  });
}

const EVENT_FIELDS = "name date time venueName address mapLink dressCode";

const toEmailEvent = (e: {
  name: string;
  date: string;
  time: string;
  venueName: string;
  address?: string | null;
  mapLink?: string | null;
  dressCode?: string | null;
}): EmailEvent => ({
  name: e.name,
  date: e.date,
  time: e.time,
  venueName: e.venueName,
  ...(e.address ? { address: e.address } : {}),
  ...(e.mapLink ? { mapLink: e.mapLink } : {}),
  ...(e.dressCode ? { dressCode: e.dressCode } : {}),
});

/**
 * For a reminder, only the events the guest has not answered yet: they need nothing more about the
 * others. An invitation lists every event the guest is invited to.
 */
async function eventsToList<T extends { _id: Types.ObjectId }>(
  kind: SendKind,
  wid: Types.ObjectId,
  guestId: Types.ObjectId,
  events: T[],
): Promise<T[]> {
  if (kind !== "reminder" || events.length === 0) return events;
  const answered = await Rsvp.find({
    weddingId: wid,
    guestId,
    eventId: { $in: events.map((e) => e._id) },
  })
    .select("eventId")
    .lean();
  const done = new Set(answered.map((a) => String(a.eventId)));
  return events.filter((e) => !done.has(String(e._id)));
}

async function loadGuestEmail(
  wid: Types.ObjectId,
  guestId: string,
  kind: SendKind,
  eventId?: string,
) {
  const gid = toObjectId(guestId);
  const [wedding, guest] = await Promise.all([
    Wedding.findById(wid).select("brideName groomName weddingDate slug rsvpCutoffDate").lean(),
    Guest.findOne({ _id: gid, weddingId: wid })
      .select("+inviteTokenEnc name email eventIds")
      .lean(),
  ]);
  if (!wedding || !guest) throw new ApiError("NOT_FOUND");
  // With one event chosen, only that one (and only if the guest is invited to it).
  const wanted = eventId
    ? guest.eventIds.filter((e) => String(e) === String(toObjectId(eventId)))
    : guest.eventIds;
  const events = await Event.find({ weddingId: wid, _id: { $in: wanted } })
    .select(EVENT_FIELDS)
    .sort({ date: 1, time: 1, _id: 1 })
    .lean();
  if (events.length === 0) {
    throw new ApiError("VALIDATION_FAILED", undefined, {
      fields: {
        guestId: eventId
          ? "This guest is not invited to that event."
          : "This guest is not invited to any event yet.",
      },
    });
  }
  // A preview of a reminder for someone who has answered everything still shows their events.
  const unanswered = await eventsToList(kind, wid, gid, events);
  const listed = unanswered.length > 0 ? unanswered : events;
  return { guest, rendered: emailFor(kind, wedding, guest, listed.map(toEmailEvent)) };
}

/** The email a guest would receive, as HTML (docs: GET /api/invitations/preview). */
export async function previewEmail(
  weddingId: string,
  guestId: string,
  kind: SendKind,
  eventId?: string,
) {
  await connectDb();
  const { rendered } = await loadGuestEmail(toObjectId(weddingId), guestId, kind, eventId);
  return { subject: rendered.subject, html: rendered.html };
}

/** Sends the preview to the member's own address. Counts toward the daily cap. */
export async function sendTestEmail(
  weddingId: string,
  memberEmail: string,
  guestId: string,
  kind: SendKind,
): Promise<{ ok: true }> {
  await connectDb();
  const { rendered } = await loadGuestEmail(toObjectId(weddingId), guestId, kind);
  // Every email uses a place in the one daily budget all weddings share, so a member can only
  // send a few tests an hour.
  const release = await reserve(`test-email:${weddingId}`, TESTS_PER_HOUR, HOUR);
  try {
    await sendMail({ to: memberEmail, ...rendered, subject: `[Test] ${rendered.subject}` });
  } catch (err) {
    await release().catch(() => {});
    // The test goes to the member's own address and the request has no email field, so a refusal
    // is told as a plain message about their account address (no `fields`).
    if (err instanceof MailError && err.kind === "rejected") {
      throw new ApiError(
        "VALIDATION_FAILED",
        "We couldn't send the test email to your account's email address.",
      );
    }
    throw err;
  }
  return { ok: true };
}

// ---- starting a send ----

/** The send, with how many guests were left out for having no email address (docs: inside `send`). */
export type StartedSend = { send: SendView & { skippedNoEmail: number } };

/**
 * Fixes the list of guests to email: those invited to at least one of the chosen events (or, with
 * none chosen, to any event), narrowed by the filter. A reminder keeps only guests who have not
 * answered at least one of their chosen events. Guests without an email are counted and left out.
 */
export async function startSend(
  weddingId: string,
  userId: string,
  input: StartSendInput,
): Promise<StartedSend> {
  await connectDb();
  const wid = toObjectId(weddingId);

  const eventIds = await resolveEventIds(wid, input.eventIds);

  await assertNoActiveSend(wid);

  // Past the cut-off day guests can no longer reply, so an email asking them to would mislead.
  const w = await Wedding.findById(wid).select("rsvpCutoffDate").lean();
  if (w && !isRsvpOpen(w.rsvpCutoffDate)) {
    throw new ApiError("VALIDATION_FAILED", undefined, {
      fields: {
        kind: "The RSVP cut-off has passed. Move the cut-off date in Settings to send more.",
      },
    });
  }

  const guests = await findAudience(wid, input.kind, eventIds, input.guestFilter);

  const withEmail = guests.filter((g) => !!g.email);
  const skippedNoEmail = guests.length - withEmail.length;
  if (withEmail.length === 0) {
    throw new ApiError("VALIDATION_FAILED", undefined, {
      fields: { guestFilter: "There is no guest with an email address to send to." },
    });
  }

  const created = await InvitationSend.create({
    weddingId: wid,
    kind: input.kind,
    eventIds,
    guestIds: withEmail.map((g) => g._id),
    startedBy: toObjectId(userId),
    status: "in_progress",
  });
  // Two starts at the same moment can both pass the check above. The older one keeps the place.
  const first = await InvitationSend.findOne({ weddingId: wid, status: { $in: ACTIVE } })
    .sort({ _id: 1 })
    .select("_id")
    .lean();
  if (first && String(first._id) !== String(created._id)) {
    await InvitationSend.deleteOne({ _id: created._id });
    throw new ApiError("SEND_IN_PROGRESS");
  }
  return { send: { ...toView(created.toObject() as SendDoc), skippedNoEmail } };
}

async function assertNoActiveSend(wid: Types.ObjectId) {
  // A paused send counts too: it is only waiting for tomorrow.
  if (await InvitationSend.exists({ weddingId: wid, status: { $in: ACTIVE } })) {
    throw new ApiError("SEND_IN_PROGRESS");
  }
}

// ---- reading sends ----

async function findSend(wid: Types.ObjectId, id: string) {
  const send = await InvitationSend.findOne({ _id: toObjectId(id), weddingId: wid }).lean();
  if (!send) throw new ApiError("NOT_FOUND");
  return send as SendDoc;
}

export async function listSends(weddingId: string): Promise<{ items: SendView[] }> {
  await connectDb();
  const sends = await InvitationSend.find({ weddingId: toObjectId(weddingId) })
    .sort({ createdAt: -1, _id: -1 })
    .limit(10)
    .lean();
  return { items: sends.map((s) => toView(s as SendDoc)) };
}

export async function getSend(weddingId: string, id: string) {
  await connectDb();
  const wid = toObjectId(weddingId);
  const send = await findSend(wid, id);
  const failed = send.failedGuestIds.length
    ? await Guest.find({ weddingId: wid, _id: { $in: send.failedGuestIds } })
        .select("name email")
        .sort({ name: 1, _id: 1 })
        .lean()
    : [];
  const why = new Map((send.failedReasons ?? []).map((r) => [String(r.guestId), r.reason]));
  return {
    send: toView(send),
    failedGuests: failed.map((g) => ({
      id: String(g._id),
      name: g.name,
      ...(g.email ? { email: g.email } : {}),
      // Why, in our own words: never the provider's text, which can quote the address.
      reason: why.get(String(g._id)) ?? "failed",
    })),
  };
}

// ---- sending the next batch ----

export type BatchResult = {
  send: SendView;
  quota: Quota;
  /**
   * Set when the email provider asked us to slow down: nothing is lost, the guests are still
   * waiting, and the next call is refused (SEND_BUSY) until this many seconds have passed.
   */
  retryAfterSeconds?: number;
  /**
   * Why the send is waiting, with `retryAfterSeconds`: `provider_busy` (a rate limit, try again
   * shortly) or `email_setup` (the email login, domain or account is refused: the settings need
   * fixing, and waiting alone will not help).
   */
  reason?: WaitReason;
};

export type WaitReason = "provider_busy" | "email_setup";

/** How long a send waits after the provider says "not now" when it does not say how long. */
const DEFAULT_BACKOFF_SECONDS = 60;
const MAX_BACKOFF_SECONDS = 15 * 60;

class LockLost extends Error {}

/** What a batch reports besides the send's own progress. */
type Outcome = { retryAfterSeconds?: number; reason?: WaitReason };

/**
 * Sends the next batch (up to BATCH_SIZE emails) and records progress. Only one batch of a send
 * runs at a time: the call first claims the send with an atomic update that succeeds only when no
 * unexpired claim exists, so two calls at once cannot email the same guest twice (the second
 * gets 409 SEND_BUSY). Progress is written after EVERY email, so even a crash mid-batch can
 * repeat at most the one email that was in flight.
 */
export async function nextBatch(weddingId: string, id: string): Promise<BatchResult> {
  await connectDb();
  const wid = toObjectId(weddingId);
  const sendId = toObjectId(id);

  // A send can wait for days (the daily limit), so the cut-off may pass in the middle of it. No
  // more emails then: they would ask for a reply the guest can no longer give. Checked before the
  // claim, so a paused send stays as it is. A send with nobody left may still finish.
  if (!(await repliesOpen(wid))) {
    const current = await findSend(wid, id);
    const handled = current.sentGuestIds.length + current.failedGuestIds.length;
    if (
      (ACTIVE as readonly string[]).includes(current.status) &&
      current.guestIds.length > handled
    ) {
      throw cutoffPassed();
    }
  }

  let lock = new Date(Date.now() + LOCK_MS);
  const claimed = await InvitationSend.findOneAndUpdate(
    {
      _id: sendId,
      weddingId: wid,
      status: { $in: ACTIVE },
      $or: [
        { lockedUntil: { $exists: false } },
        { lockedUntil: null },
        { lockedUntil: { $lte: new Date() } },
      ],
    },
    { $set: { lockedUntil: lock, status: "in_progress" }, $unset: { pauseReason: 1 } },
    { returnDocument: "after" },
  ).lean();

  if (!claimed) {
    const current = await findSend(wid, id); // 404 if it is not this wedding's
    if ((ACTIVE as readonly string[]).includes(current.status)) {
      // How long the claim still has (a running batch, or a wait the provider asked for), so
      // the browser can wait that long instead of giving up.
      const left = (current.lockedUntil?.getTime() ?? 0) - Date.now();
      throw new ApiError("SEND_BUSY", undefined, {
        retryAfterSeconds: Math.max(1, Math.ceil(left / 1000)),
      });
    }
    // Finished or cancelled: nothing to send; report where it ended.
    return { send: toView(current), quota: await remaining() };
  }

  const outcome: Outcome = {};
  try {
    await runBatch(
      claimed as SendDoc,
      wid,
      () => lock,
      (next) => (lock = next),
      outcome,
    );
  } catch (err) {
    if (!(err instanceof LockLost)) {
      await releaseLock(sendId, lock);
      throw err;
    }
  }
  if (outcome.retryAfterSeconds !== undefined) {
    // Keep the claim for the wait: any call before it is over gets SEND_BUSY, and the guests that
    // were not reached stay pending, so the send carries on from the same place afterwards.
    await InvitationSend.updateOne(
      { _id: sendId, lockedUntil: lock },
      { $set: { lockedUntil: new Date(Date.now() + outcome.retryAfterSeconds * 1000) } },
    );
  } else {
    await releaseLock(sendId, lock);
  }
  return {
    send: toView(await findSend(wid, id)),
    quota: await remaining(),
    ...(outcome.retryAfterSeconds !== undefined
      ? { retryAfterSeconds: outcome.retryAfterSeconds, reason: outcome.reason }
      : {}),
  };
}

const remaining = () => getQuota();

const releaseLock = (id: Types.ObjectId, lock: Date) =>
  InvitationSend.updateOne({ _id: id, lockedUntil: lock }, { $unset: { lockedUntil: 1 } });

async function runBatch(
  send: SendDoc,
  wid: Types.ObjectId,
  getLock: () => Date,
  setLock: (next: Date) => void,
  outcome: Outcome,
) {
  const done = new Set([...send.sentGuestIds, ...send.failedGuestIds].map(String));
  const pending = send.guestIds.filter((g) => !done.has(String(g)));
  if (pending.length === 0) return finish(send._id);

  const quota = (await getQuota()).remainingToday;
  if (quota <= 0) return pause(send._id);
  const batch = pending.slice(0, Math.min(BATCH_SIZE, quota));

  const [wedding, events] = await Promise.all([
    Wedding.findById(wid).select("brideName groomName weddingDate slug rsvpCutoffDate").lean(),
    Event.find({ weddingId: wid, _id: { $in: send.eventIds } })
      .select(EVENT_FIELDS)
      .sort({ date: 1, time: 1, _id: 1 })
      .lean(),
  ]);
  if (!wedding) throw new ApiError("NOT_FOUND");
  // Every event the send covered has been deleted: there is nothing left to invite anyone to.
  if (events.length === 0) return cancelled(send._id);

  /** Writes progress under the claim; a lost claim means someone else took over: stop. */
  const record = async (update: Record<string, unknown>) => {
    const next = new Date(Date.now() + LOCK_MS);
    const res = await InvitationSend.updateOne(
      { _id: send._id, lockedUntil: getLock(), status: "in_progress" },
      { ...update, $set: { lockedUntil: next } },
    );
    if (res.matchedCount !== 1) throw new LockLost();
    setLock(next);
  };

  let capReached: PauseReason | undefined;
  for (const gid of batch) {
    // Read just before sending, so a link regenerated a moment ago is the one that goes out.
    const guest = await Guest.findOne({ _id: gid, weddingId: wid })
      .select("+inviteTokenEnc name email eventIds")
      .lean();
    const invited = guest
      ? events.filter((e) => guest.eventIds.some((id) => String(id) === String(e._id)))
      : [];
    // A reminder lists only what the guest has not answered, read now, so a reply sent a moment
    // ago is not asked for again.
    const mine = guest ? await eventsToList(send.kind, wid, gid, invited) : [];
    // A guest deleted since the send started, taken off every event of it, or (for a reminder)
    // who has answered everything since, is simply passed over: nothing to send, nothing failed.
    if (!guest || mine.length === 0) {
      await record({ $pull: { guestIds: gid } });
      continue;
    }
    if (!guest.email) {
      await record({
        $addToSet: { failedGuestIds: gid },
        $push: { failedReasons: { guestId: gid, reason: "no_email" } },
      });
      continue;
    }
    // A fresh minute for this email (the transport gives up well before that).
    await record({});
    try {
      const mail = emailFor(send.kind, wedding, guest, mine.map(toEmailEvent));
      await sendMail({ to: guest.email, ...mail });
    } catch (err) {
      if (err instanceof ApiError && err.code === "EMAIL_CAP_REACHED") {
        capReached = err instanceof ProviderLimitError ? "provider_limit" : "daily_cap";
        break;
      }
      if (err instanceof MailError && (err.kind === "temporary" || err.kind === "setup")) {
        // The provider said "not now" (a rate limit, a busy server), or refused our login, domain
        // or account: the email was not accepted and it is not this guest's fault, so they are
        // not failed and nobody after them is tried. The batch stops here and the send waits,
        // then carries on from this same guest.
        outcome.retryAfterSeconds = Math.min(
          Math.max(err.retryAfterSeconds ?? DEFAULT_BACKOFF_SECONDS, 1),
          MAX_BACKOFF_SECONDS,
        );
        outcome.reason = err.kind === "setup" ? "email_setup" : "provider_busy";
        console.error(
          `[invitations] send ${send._id} ${
            err.kind === "setup"
              ? "stopped: the email settings are refused"
              : "paused by the email service"
          }`,
          err.code,
        );
        break;
      }
      // Ids and an error code only: the message may quote the address.
      console.error(
        `[invitations] send ${send._id} guest ${gid} failed`,
        (err as { code?: string }).code ?? "ERROR",
      );
      await record({
        $addToSet: { failedGuestIds: gid },
        $push: {
          failedReasons: {
            guestId: gid,
            reason: err instanceof MailError && err.kind === "rejected" ? "rejected" : "failed",
          },
        },
      });
      continue;
    }
    // Progress first, the guest's own dates second: a crash between them can only lose a date,
    // never cause a second email.
    await record({ $addToSet: { sentGuestIds: gid } });
    const now = new Date();
    await Guest.updateOne(
      { _id: gid, weddingId: wid },
      send.kind === "invite"
        ? { $set: { lastInviteSentAt: now } }
        : { $set: { lastReminderSentAt: now }, $inc: { reminderCount: 1 } },
    );
  }

  if (outcome.retryAfterSeconds !== undefined) return; // waiting: status and guests stay as they are

  const after = (await InvitationSend.findById(send._id)
    .select("guestIds sentGuestIds failedGuestIds status")
    .lean())!;
  const handled = new Set([...after.sentGuestIds, ...after.failedGuestIds].map(String));
  const left = after.guestIds.some((g) => !handled.has(String(g)));
  if (after.status !== "in_progress") return; // cancelled while this batch ran
  if (!left) return finish(send._id);
  if (capReached) return pause(send._id, capReached);
  if ((await getQuota()).remainingToday <= 0) return pause(send._id);
}

const finish = (id: Types.ObjectId) =>
  InvitationSend.updateOne(
    { _id: id, status: "in_progress" },
    { $set: { status: "completed", completedAt: new Date() } },
  );

const cancelled = (id: Types.ObjectId) =>
  InvitationSend.updateOne({ _id: id, status: "in_progress" }, { $set: { status: "cancelled" } });

const pause = (id: Types.ObjectId, reason: PauseReason = "daily_cap") =>
  InvitationSend.updateOne(
    { _id: id, status: "in_progress" },
    { $set: { status: "paused_daily_limit", pauseReason: reason } },
  );

// ---- retry and cancel ----

/** Puts the failed guests back in the queue and opens the send again. */
export async function retryFailed(weddingId: string, id: string): Promise<{ send: SendView }> {
  await connectDb();
  const wid = toObjectId(weddingId);
  const send = await findSend(wid, id);
  if (send.status === "cancelled") {
    throw new ApiError("VALIDATION_FAILED", "That send was cancelled. Start a new one.");
  }
  if (!(await repliesOpen(wid))) throw cutoffPassed();
  if (send.status === "completed") {
    // Opening a finished send again must not run beside another one.
    await assertNoActiveSend(wid);
  }
  const updated = await InvitationSend.findOneAndUpdate(
    { _id: send._id, weddingId: wid, status: { $ne: "cancelled" } },
    {
      $set: { failedGuestIds: [], failedReasons: [], status: "in_progress" },
      $unset: { completedAt: 1, pauseReason: 1 },
    },
    { returnDocument: "after" },
  ).lean();
  if (!updated) throw new ApiError("NOT_FOUND");
  return { send: toView(updated as SendDoc) };
}

/** Stops a send that is in progress or paused. Cancelling a finished one changes nothing. */
export async function cancelSend(weddingId: string, id: string): Promise<{ send: SendView }> {
  await connectDb();
  const wid = toObjectId(weddingId);
  const send = await findSend(wid, id);
  if (!(ACTIVE as readonly string[]).includes(send.status)) return { send: toView(send) };
  const updated = await InvitationSend.findOneAndUpdate(
    { _id: send._id, weddingId: wid, status: { $in: ACTIVE } },
    { $set: { status: "cancelled" }, $unset: { lockedUntil: 1 } },
    { returnDocument: "after" },
  ).lean();
  return { send: toView((updated ?? send) as SendDoc) };
}
