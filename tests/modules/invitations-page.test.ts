import mongoose, { Types } from "mongoose";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// The Invitations page (4C): its numbers, the counts behind the send drawer, the quota's resume
// time, why a guest failed, the new guest filters, the checklist, and its wording helpers. The
// real routes and a real database run; only the SMTP transport is replaced. No email leaves.
const sendMailSpy = vi.hoisted(() => vi.fn().mockResolvedValue({}));
vi.mock("nodemailer", () => ({
  default: { createTransport: () => ({ sendMail: sendMailSpy }) },
}));

import { GET as previewRoute } from "@/app/api/invitations/preview/route";
import { POST as audienceRoute } from "@/app/api/invitations/audience/route";
import { GET as quotaRoute } from "@/app/api/invitations/quota/route";
import { GET as sendRoute } from "@/app/api/invitations/sends/[id]/route";
import { POST as nextRoute } from "@/app/api/invitations/sends/[id]/next/route";
import { POST as retryRoute } from "@/app/api/invitations/sends/[id]/retry-failed/route";
import { POST as startRoute } from "@/app/api/invitations/sends/route";
import { GET as summaryRoute } from "@/app/api/invitations/summary/route";
import { GET as listGuestsRoute } from "@/app/api/guests/route";
import { GET as linkRoute } from "@/app/api/guests/[id]/link/route";
import { resetMailer } from "@/lib/mailer";
import { RateLimit } from "@/lib/rate-limit";
import { encryptToken, generateToken, hashToken } from "@/lib/tokens";
import { getDashboard } from "@/modules/dashboard/service";
import { Event } from "@/modules/events/model";
import { Guest } from "@/modules/guests/model";
import { copyWhenReady } from "@/modules/invitations/clipboard";
import {
  findSampleGuest,
  sampleGuestQuery,
  aboutEmails,
  cancelledLine,
  cancelWarning,
  canResumeNow,
  couldNotSend,
  CUTOFF_PASSED,
  lastFailedSend,
  nothingToSendNote,
  windowText,
  failureText,
  finishedNote,
  invitationChip,
  isUnfinished,
  limitLine,
  noEmailNote,
  parseStatusFilters,
  progressBanner,
  progressPercent,
  repliesBar,
  repliesText,
  resumeAfterText,
  sendLabel,
  statusFiltersToQuery,
  statusListQuery,
  stillWaitingLine,
  tabFilter,
  TABS,
  waiting,
} from "@/modules/invitations/format";
import type { GuestItem } from "@/modules/guests/types";
import { InvitationSend } from "@/modules/invitations/model";
import { getQuotaIfConfigured, type SendView } from "@/modules/invitations/service";
import { Wedding } from "@/modules/weddings/model";
import { Rsvp } from "@/modules/rsvp/model";
import { createMember, emptyDb, request, resetDb } from "../helpers";

beforeAll(resetDb);
beforeEach(async () => {
  await emptyDb();
  sendMailSpy.mockReset();
  sendMailSpy.mockResolvedValue({});
});
afterEach(() => {
  vi.unstubAllEnvs();
  resetMailer();
});
afterAll(() => mongoose.disconnect());

const NO_CTX = { params: Promise.resolve({}) } as never;
const ID_CTX = (id: string) => ({ params: Promise.resolve({ id }) }) as never;

async function makeEvent(weddingId: Types.ObjectId, name: string, date: string) {
  return Event.create({
    weddingId,
    name,
    type: "Haldi",
    date,
    time: "10:00",
    venueName: `${name} Hall`,
  });
}

let counter = 0;
async function makeGuest(
  weddingId: Types.ObjectId,
  eventIds: Types.ObjectId[],
  extra: Record<string, unknown> = {},
) {
  const token = generateToken();
  const n = ++counter;
  const guest = await Guest.create({
    weddingId,
    name: `Guest ${String(n).padStart(3, "0")}`,
    email: `guest${n}@example.com`,
    eventIds,
    inviteTokenHash: hashToken(token),
    inviteTokenEnc: encryptToken(token),
    ...extra,
  });
  return { guest, token };
}

const answer = (
  weddingId: Types.ObjectId,
  guestId: Types.ObjectId,
  eventId: Types.ObjectId,
  attending: boolean,
  headcount = attending ? 2 : 0,
) => Rsvp.create({ weddingId, guestId, eventId, attending, headcount, respondedAt: new Date() });

async function setup() {
  const { user, weddingId } = await createMember("admin");
  const haldi = await makeEvent(weddingId, "Haldi", "2027-02-13");
  const wedding = await makeEvent(weddingId, "Wedding", "2027-02-14");
  return { userId: String(user._id), weddingId, wid: String(weddingId), haldi, wedding };
}

const call = async (
  route: (req: never, ctx: never) => Promise<Response>,
  path: string,
  options: Parameters<typeof request>[1] = {},
  ctx: unknown = NO_CTX,
) => route((await request(path, options)) as never, ctx as never);

const summary = async (userId: string) =>
  (await call(summaryRoute, "/api/invitations/summary", { userId })).json();
const audience = async (userId: string, body: unknown) =>
  call(audienceRoute, "/api/invitations/audience", { method: "POST", body, userId });
const start = (userId: string, body: unknown) =>
  call(startRoute, "/api/invitations/sends", { method: "POST", body, userId });
const next = (userId: string, id: string) =>
  call(nextRoute, `/api/invitations/sends/${id}/next`, { method: "POST", userId }, ID_CTX(id));

describe("GET /api/invitations/summary", () => {
  it("counts invited, sent, replied and not replied, and each event", async () => {
    const { userId, weddingId, haldi, wedding } = await setup();
    const a = await makeGuest(weddingId, [haldi._id, wedding._id], {
      lastInviteSentAt: new Date(),
    });
    const b = await makeGuest(weddingId, [haldi._id], { lastInviteSentAt: new Date() });
    await makeGuest(weddingId, [wedding._id]); // not sent, no reply
    await makeGuest(weddingId, []); // invited to nothing: not counted as invited
    await answer(weddingId, a.guest._id, haldi._id, true, 3);
    await answer(weddingId, a.guest._id, wedding._id, true, 2);
    await answer(weddingId, b.guest._id, haldi._id, false);

    const body = await summary(userId);
    expect(body).toMatchObject({
      guests: 4,
      invited: 3,
      sent: 2,
      replied: 2,
      notReplied: 1,
      rsvpOpen: true,
      rsvpCutoffDate: null,
      anySendCompleted: false,
    });
    const byName = Object.fromEntries(body.events.map((e: { name: string }) => [e.name, e]));
    expect(byName.Haldi).toMatchObject({ invited: 2, attending: 1, declined: 1, headcount: 3 });
    expect(byName.Wedding).toMatchObject({ invited: 2, attending: 1, declined: 0, notReplied: 1 });
    // The same numbers the dashboard shows.
    const dash = await getDashboard(String(weddingId), { userId, role: "admin" });
    expect(dash.rsvp.overall).toEqual({ invited: 3, attending: 1, declined: 1, notReplied: 1 });
  });

  it("shows zeros calmly before anything is sent, and knows the cut-off", async () => {
    const { userId } = await setup();
    const body = await summary(userId);
    expect(body).toMatchObject({ guests: 0, invited: 0, sent: 0, replied: 0, notReplied: 0 });
    expect(body.events).toHaveLength(2);
  });

  it("says the cut-off has passed", async () => {
    const { userId, weddingId } = await setup();
    await mongoose.connection
      .collection("weddings")
      .updateOne({ _id: weddingId }, { $set: { rsvpCutoffDate: "2020-01-01" } });
    expect(await summary(userId)).toMatchObject({ rsvpOpen: false, rsvpCutoffDate: "2020-01-01" });
  });

  it("needs a session, lets a Manager in, and never shows another wedding's numbers", async () => {
    const { weddingId, haldi } = await setup();
    await makeGuest(weddingId, [haldi._id]);
    expect((await call(summaryRoute, "/api/invitations/summary")).status).toBe(401);
    const manager = await createMember("manager", undefined, weddingId);
    const asManager = await call(summaryRoute, "/api/invitations/summary", {
      userId: String(manager.user._id),
    });
    expect(asManager.status).toBe(200);
    expect((await asManager.json()).guests).toBe(1);
    const other = await createMember("admin");
    expect((await summary(String(other.user._id))).guests).toBe(0);
  });

  it("holds no guest name, email, phone or link", async () => {
    const { userId, weddingId, haldi } = await setup();
    const g = await makeGuest(weddingId, [haldi._id], { phone: "9876543210" });
    const text = JSON.stringify(await summary(userId));
    for (const leak of [
      g.guest.name,
      g.guest.email!,
      "9876543210",
      g.token,
      "/i/",
      "inviteToken",
    ]) {
      expect(text).not.toContain(leak);
    }
  });
});

describe("POST /api/invitations/audience", () => {
  it("counts the same guests Start then sends to", async () => {
    const { userId, weddingId, haldi, wedding } = await setup();
    const sent = await makeGuest(weddingId, [haldi._id], { lastInviteSentAt: new Date() });
    await makeGuest(weddingId, [haldi._id, wedding._id]);
    await makeGuest(weddingId, [wedding._id]);
    await makeGuest(weddingId, [haldi._id], { email: undefined }); // no email
    await answer(weddingId, sent.guest._id, haldi._id, true);

    const counts = await (await audience(userId, { kind: "invite" })).json();
    // Not yet invited: the three that were never emailed; one of them has no email.
    expect(counts.notYetInvited).toEqual({ recipients: 2, skippedNoEmail: 1 });
    // Not replied: everyone invited who has an unanswered event (all but `sent`).
    expect(counts.notReplied).toEqual({ recipients: 2, skippedNoEmail: 1 });

    const started = await (
      await start(userId, { kind: "invite", guestFilter: { inviteStatus: "not_sent" } })
    ).json();
    expect(started.send.total).toBe(counts.notYetInvited.recipients);
    expect(started.send.skippedNoEmail).toBe(counts.notYetInvited.skippedNoEmail);
  });

  it("follows the chosen event and counts the chosen guests under the chosen kind", async () => {
    const { userId, weddingId, haldi, wedding } = await setup();
    const a = await makeGuest(weddingId, [haldi._id, wedding._id]);
    const b = await makeGuest(weddingId, [wedding._id]);
    await answer(weddingId, a.guest._id, wedding._id, true);

    const oneEvent = await (
      await audience(userId, { kind: "invite", eventIds: [String(haldi._id)] })
    ).json();
    // Only `a` is invited to Haldi.
    expect(oneEvent.notYetInvited.recipients).toBe(1);

    const chosen = await (
      await audience(userId, {
        kind: "reminder",
        eventIds: [String(wedding._id)],
        guestIds: [String(a.guest._id), String(b.guest._id)],
      })
    ).json();
    // `a` answered the wedding, so a reminder about it goes only to `b`.
    expect(chosen.chosen).toEqual({ recipients: 1, skippedNoEmail: 0 });
  });

  it("changes nothing and sends nothing", async () => {
    const { userId, weddingId, haldi } = await setup();
    await makeGuest(weddingId, [haldi._id]);
    const res = await audience(userId, { kind: "invite" });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(sendMailSpy).not.toHaveBeenCalled();
    expect(await InvitationSend.countDocuments()).toBe(0);
  });

  it("refuses a bad body, another wedding's event, and no session; counts only this wedding's guests", async () => {
    const { userId, weddingId, haldi } = await setup();
    const mine = await makeGuest(weddingId, [haldi._id]);
    const other = await createMember("admin");
    const theirEvent = await makeEvent(other.weddingId, "Nikah", "2027-03-01");
    const theirs = await makeGuest(other.weddingId, [theirEvent._id]);

    expect(
      (
        await call(audienceRoute, "/api/invitations/audience", {
          method: "POST",
          body: { kind: "invite" },
        })
      ).status,
    ).toBe(401);
    expect((await audience(userId, { kind: "nope" })).status).toBe(400);
    const foreign = await audience(userId, { kind: "invite", eventIds: [String(theirEvent._id)] });
    expect(foreign.status).toBe(400);
    expect((await foreign.json()).error.code).toBe("VALIDATION_FAILED");
    // Another wedding's guest id counts for nothing.
    const counted = await (
      await audience(userId, {
        kind: "invite",
        guestIds: [String(mine.guest._id), String(theirs.guest._id)],
      })
    ).json();
    expect(counted.chosen.recipients).toBe(1);

    const manager = await createMember("manager", undefined, weddingId);
    expect((await audience(String(manager.user._id), { kind: "invite" })).status).toBe(200);
  });

  it("is refused from another site", async () => {
    const { userId } = await setup();
    const res = await call(audienceRoute, "/api/invitations/audience", {
      method: "POST",
      body: { kind: "invite" },
      userId,
      origin: "https://evil.example",
    });
    expect(res.status).toBe(403);
  });
});

describe("GET /api/invitations/quota: when it can resume, and development mode", () => {
  const hit = (minutesAgo: number) => ({
    key: "email:daily",
    createdAt: new Date(Date.now() - minutesAgo * 60_000),
    expiresAt: new Date(Date.now() + 86_400_000),
  });
  const quota = async (userId: string) =>
    (await call(quotaRoute, "/api/invitations/quota", { userId })).json();

  it("has no resume time while there is room", async () => {
    const { userId } = await setup();
    await RateLimit.collection.insertMany(Array.from({ length: 10 }, () => hit(30)));
    const q = await quota(userId);
    expect(q).toMatchObject({ cap: 450, usedLast24h: 10, remainingToday: 440, resumeAt: null });
  });

  it("at the cap, a place opens when the oldest counted email leaves the 24-hour window", async () => {
    const { userId } = await setup();
    // 450 emails: the oldest sent 600 minutes ago, the rest more recently.
    await RateLimit.collection.insertMany([
      hit(600),
      ...Array.from({ length: 449 }, () => hit(10)),
    ]);
    const q = await quota(userId);
    expect(q.remainingToday).toBe(0);
    const expected = Date.now() - 600 * 60_000 + 24 * 3_600_000;
    expect(Math.abs(new Date(q.resumeAt).getTime() - expected)).toBeLessThan(5_000);
    expect(canResumeNow(q.resumeAt)).toBe(false);
  });

  it("over the cap, it waits for the hit that brings the count back under", async () => {
    const { userId } = await setup();
    // 452 in the window (the cap was lowered once): three must age out before there is room.
    await RateLimit.collection.insertMany([
      hit(900),
      hit(800),
      hit(700),
      hit(600),
      ...Array.from({ length: 448 }, () => hit(5)),
    ]);
    const q = await quota(userId);
    expect(q.usedLast24h).toBe(452);
    const expected = Date.now() - 700 * 60_000 + 24 * 3_600_000;
    expect(Math.abs(new Date(q.resumeAt).getTime() - expected)).toBeLessThan(5_000);
  });

  it("tells members where development mode sends everything, and never in production", async () => {
    const { userId } = await setup();
    expect((await quota(userId)).devRedirect).toBeUndefined();

    vi.stubEnv("EMAIL_DEV_REDIRECT", "me@example.org");
    resetMailer();
    expect((await quota(userId)).devRedirect).toBe("me@example.org");

    vi.stubEnv("NODE_ENV", "production");
    resetMailer();
    expect((await quota(userId)).devRedirect).toBeUndefined();
  });

  it("needs a session", async () => {
    expect((await call(quotaRoute, "/api/invitations/quota")).status).toBe(401);
  });
});

describe("why a guest failed", () => {
  const rejected = Object.assign(new Error("550 no such user"), {
    responseCode: 550,
    response: "550 5.1.1 no such user",
  });

  it("keeps the reason in our own words, shows it, and clears it on retry", async () => {
    const { userId, weddingId, haldi } = await setup();
    const a = await makeGuest(weddingId, [haldi._id]);
    const b = await makeGuest(weddingId, [haldi._id]);
    const c = await makeGuest(weddingId, [haldi._id]);
    const d = await makeGuest(weddingId, [haldi._id]);
    const started = await (await start(userId, { kind: "invite" })).json();
    const id = started.send.id as string;
    // `d` loses their address after the send began; `a` is refused; `b` fails oddly.
    await Guest.updateOne({ _id: d.guest._id }, { $unset: { email: 1 } });
    sendMailSpy.mockImplementation(async (mail: { to: string }) => {
      if (mail.to === a.guest.email) throw rejected;
      if (mail.to === b.guest.email) throw new Error("socket closed for " + mail.to);
      return {};
    });
    const logs = vi.spyOn(console, "error").mockImplementation(() => {});
    const batch = await (await next(userId, id)).json();
    expect(batch.send).toMatchObject({ status: "completed", sent: 1, failed: 3 });
    expect(JSON.stringify(logs.mock.calls)).not.toContain("@");
    logs.mockRestore();

    const detail = await (
      await call(sendRoute, `/api/invitations/sends/${id}`, { userId }, ID_CTX(id))
    ).json();
    const why = Object.fromEntries(
      detail.failedGuests.map((g: { id: string; reason: string }) => [g.id, g.reason]),
    );
    expect(why[String(a.guest._id)]).toBe("rejected");
    expect(why[String(b.guest._id)]).toBe("failed");
    expect(why[String(d.guest._id)]).toBe("no_email");
    expect(why[String(c.guest._id)]).toBeUndefined();
    // Never the provider's words.
    expect(JSON.stringify(detail)).not.toMatch(/no such user|socket closed/);
    expect(failureText("rejected")).toBe("The mail server rejected the address");
    expect(failureText("no_email")).toBe("No email address");
    expect(failureText("failed")).toBe("Could not be sent");
    expect(failureText("anything else")).toBe("Could not be sent");

    // Retry puts them back and forgets the old reasons.
    await call(
      retryRoute,
      `/api/invitations/sends/${id}/retry-failed`,
      { method: "POST", userId },
      ID_CTX(id),
    );
    const after = await InvitationSend.findById(id).lean();
    expect(after!.failedGuestIds).toHaveLength(0);
    expect(after!.failedReasons).toHaveLength(0);
  });
});

describe("the guest list filters behind the tabs", () => {
  const list = async (userId: string, query: string) =>
    (await call(listGuestsRoute, `/api/guests?${query}`, { userId })).json();

  it("inviteStatus=emailed finds guests an invitation was sent to, opened or not", async () => {
    const { userId, weddingId, haldi } = await setup();
    const sent = await makeGuest(weddingId, [haldi._id], { lastInviteSentAt: new Date() });
    const opened = await makeGuest(weddingId, [haldi._id], {
      lastInviteSentAt: new Date(),
      inviteOpenedAt: new Date(),
    });
    await makeGuest(weddingId, [haldi._id]);
    const body = await list(userId, "inviteStatus=emailed");
    expect(body.items.map((g: { id: string }) => g.id).sort()).toEqual(
      [String(sent.guest._id), String(opened.guest._id)].sort(),
    );
    expect(body.total).toBe(2);
  });

  it("replyStatus finds guests with any answer, or none, without an event", async () => {
    const { userId, weddingId, haldi, wedding } = await setup();
    const a = await makeGuest(weddingId, [haldi._id, wedding._id]);
    const b = await makeGuest(weddingId, [haldi._id]);
    await answer(weddingId, a.guest._id, wedding._id, true);
    const replied = await list(userId, "replyStatus=replied");
    expect(replied.items.map((g: { id: string }) => g.id)).toEqual([String(a.guest._id)]);
    const none = await list(userId, "replyStatus=none");
    expect(none.items.map((g: { id: string }) => g.id)).toEqual([String(b.guest._id)]);
    // The tab "Sent, no reply": emailed and no answer.
    await Guest.updateOne({ _id: b.guest._id }, { lastInviteSentAt: new Date() });
    const sentNoReply = await list(userId, "inviteStatus=emailed&replyStatus=none");
    expect(sentNoReply.items.map((g: { id: string }) => g.id)).toEqual([String(b.guest._id)]);
    // A bad value is refused.
    expect((await call(listGuestsRoute, "/api/guests?replyStatus=maybe", { userId })).status).toBe(
      400,
    );
  });

  it("the tabs map to those filters", () => {
    expect(tabFilter("all")).toEqual({});
    expect(tabFilter("not_sent")).toEqual({ inviteStatus: "not_emailed" });
    expect(tabFilter("sent_no_reply")).toEqual({ inviteStatus: "emailed", replyStatus: "none" });
    expect(tabFilter("replied")).toEqual({ replyStatus: "replied" });
    expect(TABS).toHaveLength(4);
    const q = new URLSearchParams(statusListQuery({ tab: "sent_no_reply", q: " rao " }, 25, "cur"));
    expect(Object.fromEntries(q)).toEqual({
      limit: "25",
      inviteStatus: "emailed",
      replyStatus: "none",
      q: "rao",
      cursor: "cur",
    });
  });
});

describe("the setup checklist", () => {
  it("ticks 'Send invitations' once a send has finished", async () => {
    const { userId, weddingId, haldi } = await setup();
    await makeGuest(weddingId, [haldi._id]);
    const dash = () => getDashboard(String(weddingId), { userId, role: "admin" });
    expect((await dash()).setup.invitations).toBe(false);
    const started = await (await start(userId, { kind: "invite" })).json();
    // Started but not finished: not ticked.
    expect((await dash()).setup.invitations).toBe(false);
    await next(userId, started.send.id);
    expect((await dash()).setup.invitations).toBe(true);
    expect((await summary(userId)).anySendCompleted).toBe(true);
  });
});

describe("copying a guest's link", () => {
  it("is for members only, is never cached, and the link is in no other answer", async () => {
    const { userId, weddingId, haldi } = await setup();
    const g = await makeGuest(weddingId, [haldi._id]);
    const path = `/api/guests/${g.guest._id}/link`;
    expect((await call(linkRoute, path, {}, ID_CTX(String(g.guest._id)))).status).toBe(401);
    const res = await call(linkRoute, path, { userId }, ID_CTX(String(g.guest._id)));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const { link } = await res.json();
    expect(link).toContain(g.token);

    // Another wedding's member cannot get it.
    const other = await createMember("admin");
    expect(
      (await call(linkRoute, path, { userId: String(other.user._id) }, ID_CTX(String(g.guest._id))))
        .status,
    ).toBe(404);

    // Nothing else the page loads carries the token or a link.
    const started = await (await start(userId, { kind: "invite" })).json();
    const everything = JSON.stringify([
      await summary(userId),
      await (await audience(userId, { kind: "invite" })).json(),
      await (await call(quotaRoute, "/api/invitations/quota", { userId })).json(),
      started,
      await (await next(userId, started.send.id)).json(),
      await (await call(listGuestsRoute, "/api/guests", { userId })).json(),
    ]);
    expect(everything).not.toContain(g.token);
    expect(everything).not.toContain("/i/");
  });
});

describe("wording and numbers on the page", () => {
  it("shows the invitation chip: sent, not sent, no email, and when the link was opened", () => {
    expect(invitationChip({ email: "a@x.com", lastInviteSentAt: "2027-01-12T06:00:00Z" })).toEqual({
      label: "Sent 12 Jan",
      tone: "sent",
    });
    expect(
      invitationChip({
        email: "a@x.com",
        lastInviteSentAt: "2027-01-12T06:00:00Z",
        inviteOpenedAt: "2027-01-13T06:00:00Z",
      }),
    ).toEqual({ label: "Sent 12 Jan", tone: "sent", title: "Opened the link on 13 Jan" });
    expect(invitationChip({ email: "a@x.com" })).toEqual({ label: "Not sent", tone: "not_sent" });
    expect(invitationChip({})).toEqual({ label: "No email", tone: "no_email" });
    // Never says the email was read.
    expect(
      JSON.stringify([
        invitationChip({
          email: "a@x.com",
          lastInviteSentAt: "2027-01-12T06:00:00Z",
          inviteOpenedAt: "2027-01-13T06:00:00Z",
        }),
      ]),
    ).not.toMatch(/\bread\b/i);
  });

  it("says how many events a guest has replied to", () => {
    expect(repliesText({ replied: 3, of: 3 })).toBe("3 of 3 events");
    expect(repliesText({ replied: 1, of: 2 })).toBe("1 of 2 events");
    expect(repliesText({ replied: 0, of: 2 })).toBe("No reply yet");
    expect(repliesText({ replied: 0, of: 0 })).toBe("—");
  });

  it("works out the thin reply bar", () => {
    expect(repliesBar({ invited: 10, attending: 5, declined: 3 })).toBe(80);
    expect(repliesBar({ invited: 0, attending: 0, declined: 0 })).toBe(0);
    expect(repliesBar({ invited: 2, attending: 5, declined: 5 })).toBe(100);
  });

  it("words the progress, the labels and the notes", () => {
    const send = { total: 396, sent: 118, failed: 2 };
    expect(progressBanner(send)).toBe("Send in progress. 120 of 396 sent.");
    expect(progressPercent(send)).toBe(30);
    expect(progressPercent({ total: 0, sent: 0, failed: 0 })).toBe(0);
    expect(waiting(send)).toBe(276);
    expect(isUnfinished({ status: "in_progress" })).toBe(true);
    expect(isUnfinished({ status: "paused_daily_limit" })).toBe(true);
    expect(isUnfinished({ status: "completed" })).toBe(false);
    expect(isUnfinished({ status: "cancelled" })).toBe(false);
    expect(sendLabel("invite", 84)).toBe("Send 84 invitations");
    expect(sendLabel("invite", 1)).toBe("Send 1 invitation");
    expect(sendLabel("reminder", 125)).toBe("Send 125 reminders");
    expect(sendLabel("reminder", 1)).toBe("Send 1 reminder");
    expect(aboutEmails(84, 90)).toBe("About 84 emails. Your daily limit is 90.");
    expect(noEmailNote(12)).toBe("12 guests have no email and will be skipped.");
    expect(noEmailNote(1)).toBe("1 guest has no email and will be skipped.");
    expect(finishedNote(2, 12)).toBe("2 emails could not be sent and 12 guests have no email.");
    expect(finishedNote(0, 0)).toBeNull();
    expect(finishedNote(1, 0)).toBe("1 email could not be sent.");
    expect(limitLine(90, 52)).toBe(
      "90 emails were sent in the last 24 hours. 52 invitations are waiting.",
    );
    expect(stillWaitingLine(52)).toBe(
      "52 invitations are still waiting. Come back tomorrow and press Resume.",
    );
    expect(limitLine(40, 50, "reminder")).toBe(
      "40 emails were sent in the last 24 hours. 50 reminders are waiting.",
    );
    expect(stillWaitingLine(1, "reminder")).toBe(
      "1 reminder is still waiting. Come back tomorrow and press Resume.",
    );
  });

  it("gives the resume time in the viewer's own time zone, never a fixed clock time", () => {
    const now = new Date("2027-01-12T10:00:00Z");
    const at = "2027-01-13T04:00:00Z"; // 9:30 in Kolkata, 04:00 UTC
    expect(resumeAfterText(at, now, "Asia/Kolkata")).toBe("You can resume after 9:30 AM tomorrow.");
    expect(resumeAfterText(at, now, "UTC")).toBe("You can resume after 4:00 AM tomorrow.");
    expect(resumeAfterText("2027-01-12T18:30:00Z", now, "UTC")).toBe(
      "You can resume after 6:30 PM.",
    );
    expect(resumeAfterText("2027-01-15T04:00:00Z", now, "UTC")).toBe(
      "You can resume after 4:00 AM on 15 Jan.",
    );
    expect(resumeAfterText("2027-01-12T09:00:00Z", now, "UTC")).toBe("You can resume now.");
    expect(resumeAfterText(null, now)).toBe("You can resume now.");
    expect(canResumeNow(at, now)).toBe(false);
    expect(canResumeNow("2027-01-12T09:59:00Z", now)).toBe(true);
    expect(canResumeNow(null, now)).toBe(true);
    // No "transmission window" wording anywhere.
    expect(JSON.stringify([resumeAfterText(at, now), limitLine(1, 1)])).not.toMatch(
      /transmission/i,
    );
  });

  it("reads and writes the address bar without the page number", () => {
    expect(parseStatusFilters(new URLSearchParams(""))).toEqual({ tab: "all", q: "" });
    expect(parseStatusFilters(new URLSearchParams("tab=replied&q=rao"))).toEqual({
      tab: "replied",
      q: "rao",
    });
    expect(parseStatusFilters(new URLSearchParams("tab=bogus")).tab).toBe("all");
    expect(parseStatusFilters(new URLSearchParams(`q=${"x".repeat(300)}`)).q).toHaveLength(100);
    expect(statusFiltersToQuery({ tab: "all", q: "" })).toBe("");
    expect(statusFiltersToQuery({ tab: "not_sent", q: " rao " })).toBe("tab=not_sent&q=rao");
  });
});

describe("review fixes: the provider's own limit", () => {
  it("is told apart from our daily cap, and forgotten when the send runs again", async () => {
    const { userId, weddingId, haldi } = await setup();
    for (let i = 0; i < 3; i++) await makeGuest(weddingId, [haldi._id]);
    const started = await (await start(userId, { kind: "invite" })).json();
    const id = started.send.id as string;
    const reply = "451 You have reached your daily email sending quota";
    sendMailSpy.mockRejectedValue(
      Object.assign(new Error(reply), { responseCode: 451, response: reply }),
    );
    const logs = vi.spyOn(console, "error").mockImplementation(() => {});
    const paused = await (await next(userId, id)).json();
    logs.mockRestore();
    expect(paused.send).toMatchObject({
      status: "paused_daily_limit",
      pauseReason: "provider_limit",
      failed: 0,
    });
    // Our own count has room, so there is no time of ours to wait for.
    expect(paused.quota.remainingToday).toBeGreaterThan(0);
    expect(paused.quota.resumeAt).toBeNull();

    sendMailSpy.mockReset();
    sendMailSpy.mockResolvedValue({});
    const done = await (await next(userId, id)).json();
    expect(done.send).toMatchObject({ status: "completed", sent: 3 });
    expect(done.send.pauseReason).toBeUndefined();
    expect((await InvitationSend.findById(id).lean())!.pauseReason).toBeUndefined();
  });

  it("says 'daily_cap' for our own cap", async () => {
    const { userId, weddingId, haldi } = await setup();
    await makeGuest(weddingId, [haldi._id]);
    await RateLimit.collection.insertMany(
      Array.from({ length: 450 }, () => ({
        key: "email:daily",
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 86_400_000),
      })),
    );
    const started = await (await start(userId, { kind: "invite" })).json();
    const paused = await (await next(userId, started.send.id)).json();
    expect(paused.send).toMatchObject({ status: "paused_daily_limit", pauseReason: "daily_cap" });
    expect(paused.quota.resumeAt).toEqual(expect.any(String));
  });
});

describe("review fixes: a held send says for how long", () => {
  it("answers SEND_BUSY with Retry-After from the claim", async () => {
    const { userId, weddingId, haldi } = await setup();
    await makeGuest(weddingId, [haldi._id]);
    const started = await (await start(userId, { kind: "invite" })).json();
    await InvitationSend.updateOne(
      { _id: started.send.id },
      { lockedUntil: new Date(Date.now() + 600_000) },
    );
    const res = await next(userId, started.send.id);
    expect(res.status).toBe(409);
    const wait = Number(res.headers.get("retry-after"));
    expect(wait).toBeGreaterThan(590);
    expect(wait).toBeLessThanOrEqual(600);
    expect(sendMailSpy).not.toHaveBeenCalled();
  });
});

describe("review fixes: a link opened before any email went out", () => {
  it("is 'Not sent' in the chip, the tab, the drawer's count and the send", async () => {
    const { userId, weddingId, haldi } = await setup();
    // The link was copied, shared by chat and opened: no email yet.
    const shared = await makeGuest(weddingId, [haldi._id], { inviteOpenedAt: new Date() });
    expect(invitationChip({ email: "a@x.com", inviteOpenedAt: "2027-01-13T06:00:00Z" })).toEqual({
      label: "Not sent",
      tone: "not_sent",
      title: "Opened the link on 13 Jan",
    });
    const query = statusListQuery({ tab: "not_sent", q: "" }, 25);
    const tab = await (await call(listGuestsRoute, `/api/guests?${query}`, { userId })).json();
    expect(tab.items.map((g: { id: string }) => g.id)).toEqual([String(shared.guest._id)]);
    const counts = await (await audience(userId, { kind: "invite" })).json();
    expect(counts.notYetInvited.recipients).toBe(1);
    const started = await (
      await start(userId, { kind: "invite", guestFilter: { inviteStatus: "not_emailed" } })
    ).json();
    expect(started.send.total).toBe(1);
    // The API's older meaning of not_sent is unchanged.
    const older = await (
      await call(listGuestsRoute, "/api/guests?inviteStatus=not_sent", { userId })
    ).json();
    expect(older.total).toBe(0);
  });
});

describe("review fixes: the preview follows 'Only one event'", () => {
  it("lists just that event, and says when the guest is not invited to it", async () => {
    const { userId, weddingId, haldi, wedding } = await setup();
    const both = await makeGuest(weddingId, [haldi._id, wedding._id]);
    const one = await makeGuest(weddingId, [haldi._id]);
    const preview = (guestId: unknown, extra = "") =>
      call(previewRoute, `/api/invitations/preview?guestId=${guestId}&kind=invite${extra}`, {
        userId,
      });
    const all = await (await preview(both.guest._id)).json();
    expect(all.html).toContain("Haldi Hall");
    expect(all.html).toContain("Wedding Hall");
    const only = await (await preview(both.guest._id, `&eventId=${wedding._id}`)).json();
    expect(only.html).toContain("Wedding Hall");
    expect(only.html).not.toContain("Haldi Hall");
    const not = await preview(one.guest._id, `&eventId=${wedding._id}`);
    expect(not.status).toBe(400);
    expect((await not.json()).error.fields.guestId).toBe(
      "This guest is not invited to that event.",
    );
  });
});

describe("review fixes: copying a link that has to be fetched first", () => {
  class Item {
    constructor(public parts: Record<string, Promise<Blob>>) {}
  }
  const ItemClass = Item as unknown as typeof ClipboardItem;
  const link = "https://app.example/i/abc";

  it("starts the clipboard write before the link has arrived (Safari needs this)", async () => {
    const order: string[] = [];
    let written = "";
    let arrive!: (v: string) => void;
    const result = copyWhenReady(
      () => new Promise<string>((resolve) => (arrive = resolve)),
      {
        write: async (items) => {
          order.push("write started");
          written = await (await (items[0] as unknown as Item).parts["text/plain"]!).text();
        },
      },
      ItemClass,
    );
    // Synchronously, with nothing fetched yet.
    expect(order).toEqual(["write started"]);
    arrive(link);
    expect(await result).toBe("copied");
    expect(written).toBe(link);
  });

  it("falls back to writeText where a promise cannot be handed over", async () => {
    const writeText = vi.fn(async () => {});
    expect(await copyWhenReady(async () => link, { writeText }, undefined)).toBe("copied");
    expect(writeText).toHaveBeenCalledWith(link);
    const old = {
      write: async () => {
        throw new TypeError("promises not supported");
      },
      writeText,
    };
    expect(await copyWhenReady(async () => link, old, ItemClass)).toBe("copied");
  });

  it("tells a link that could not be fetched from a browser that refused", async () => {
    const writeText = vi.fn(async () => {
      throw new Error("NotAllowedError");
    });
    expect(await copyWhenReady(async () => link, { writeText }, undefined)).toBe("refused");
    expect(await copyWhenReady(async () => undefined, { writeText }, undefined)).toBe(
      "unavailable",
    );
    const write = async (items: ClipboardItem[]) => {
      await (items[0] as unknown as Item).parts["text/plain"];
    };
    expect(await copyWhenReady(async () => undefined, { write }, ItemClass)).toBe("unavailable");
    expect(await copyWhenReady(async () => link, undefined, undefined)).toBe("refused");
  });
});

describe("review fixes: a cancelled send's wording", () => {
  it("says what went out and what did not", () => {
    expect(cancelledLine(20, 32, "invite")).toBe(
      "20 invitations were sent before it stopped. 32 guests were not emailed.",
    );
    expect(cancelledLine(1, 1, "reminder")).toBe(
      "1 reminder was sent before it stopped. 1 guest was not emailed.",
    );
  });
});

describe("QA fixes: nothing is sent after the RSVP cut-off", () => {
  async function running(guests: number) {
    const { user, weddingId } = await createMember("admin");
    const haldi = await makeEvent(weddingId, "Haldi", "2027-02-11");
    for (let i = 0; i < guests; i++) await makeGuest(weddingId, [haldi._id]);
    const userId = String(user._id);
    const res = await startRoute(
      await request("/api/invitations/sends", { method: "POST", body: { kind: "invite" }, userId }),
      NO_CTX,
    );
    const { send } = (await res.json()) as { send: { id: string } };
    const post = async (route: typeof nextRoute, action: string) =>
      route(
        await request(`/api/invitations/sends/${send.id}/${action}`, { method: "POST", userId }),
        ID_CTX(send.id),
      );
    return {
      weddingId,
      id: send.id,
      next: () => post(nextRoute, "next"),
      retry: () => post(retryRoute as unknown as typeof nextRoute, "retry-failed"),
    };
  }
  const close = (weddingId: Types.ObjectId, date = "2020-01-01") =>
    Wedding.updateOne({ _id: weddingId }, { rsvpCutoffDate: date });

  it("refuses to carry on a waiting send, leaves it as it was, and resumes once reopened", async () => {
    const s = await running(30);
    expect((await s.next()).status).toBe(200);
    await InvitationSend.updateOne(
      { _id: s.id },
      { status: "paused_daily_limit", pauseReason: "daily_cap" },
    );
    await close(s.weddingId);
    const res = await s.next();
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.message).toBe(CUTOFF_PASSED);
    expect(body.error.fields.cutoff).toBe(CUTOFF_PASSED);
    expect(sendMailSpy).toHaveBeenCalledTimes(20);
    expect(await InvitationSend.findById(s.id).lean()).toMatchObject({
      status: "paused_daily_limit",
      pauseReason: "daily_cap",
    });
    await close(s.weddingId, "2099-01-01");
    expect((await (await s.next()).json()).send).toMatchObject({ status: "completed", sent: 30 });
  });

  it("refuses to retry failed guests after the cut-off, keeping them listed", async () => {
    const s = await running(3);
    const error = Object.assign(new Error("550 no"), { responseCode: 550, response: "550 no" });
    sendMailSpy.mockRejectedValueOnce(error);
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    await s.next();
    quiet.mockRestore();
    await close(s.weddingId);
    const res = await s.retry();
    expect(res.status).toBe(400);
    expect((await res.json()).error.fields.cutoff).toBe(CUTOFF_PASSED);
    expect((await InvitationSend.findById(s.id).lean())!.failedGuestIds).toHaveLength(1);
    expect(sendMailSpy).toHaveBeenCalledTimes(3);
  });

  it("lets a send with nobody left finish, since that emails no one", async () => {
    const s = await running(2);
    await s.next();
    await InvitationSend.updateOne({ _id: s.id }, { status: "in_progress" });
    await close(s.weddingId);
    expect((await (await s.next()).json()).send.status).toBe("completed");
    expect(sendMailSpy).toHaveBeenCalledTimes(2);
  });
});

describe("QA fixes: missing email settings", () => {
  it("answers null instead of throwing, and logs no value", async () => {
    vi.stubEnv("SMTP_HOST", "smtp.example.com");
    vi.stubEnv("SMTP_USER", "someone");
    vi.stubEnv("SMTP_PASSWORD", "re_SECRET_value");
    vi.stubEnv("EMAIL_FROM_ADDRESS", "not-an-address");
    resetMailer();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await getQuotaIfConfigured()).toBeNull();
    expect(JSON.stringify(log.mock.calls)).toContain("EMAIL_FROM_ADDRESS");
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/re_SECRET|not-an-address/);
    log.mockRestore();
  });

  it("answers the quota when they are fine", async () => {
    expect(await getQuotaIfConfigured()).toMatchObject({ usedLast24h: 0 });
  });
});

describe("QA fixes: wording and the last send's failures", () => {
  const view = (extra: Partial<SendView>): SendView => ({
    id: "1",
    kind: "invite",
    status: "completed",
    eventIds: [],
    total: 10,
    sent: 9,
    failed: 1,
    ...extra,
  });

  it("shows the last send's failures only when it is the newest and nothing is unfinished", () => {
    const bad = view({});
    expect(lastFailedSend([bad])).toBe(bad);
    expect(lastFailedSend([view({ failed: 0 }), bad])).toBeNull();
    expect(lastFailedSend([view({ status: "cancelled" })])).toBeNull();
    expect(lastFailedSend([view({ status: "in_progress" }), bad])).toBeNull();
    expect(lastFailedSend([])).toBeNull();
    expect(couldNotSend(1)).toBe("1 email could not be sent");
    expect(couldNotSend(2)).toBe("2 emails could not be sent");
  });

  it("says why nothing would go to the chosen guests", () => {
    expect(nothingToSendNote("invite", 1)).toBe(
      "This guest isn\u2019t invited to any of these events yet.",
    );
    expect(nothingToSendNote("invite", 2)).toBe(
      "The chosen guests aren\u2019t invited to any of these events yet.",
    );
    expect(nothingToSendNote("reminder", 1)).toBe(
      "This guest has nothing left to answer for these events.",
    );
  });

  it("warns what cancelling a send leaves unsent", () => {
    expect(cancelWarning(view({ status: "in_progress", total: 30, sent: 20, failed: 0 }))).toBe(
      "10 invitations will not be sent. Emails already sent stay sent, and you can start a new send afterwards.",
    );
  });

  it("shows a dash, not 'No reply yet', for a guest no invitation has gone to", () => {
    expect(repliesText({ replied: 0, of: 2 }, false)).toBe("\u2014");
    expect(repliesText({ replied: 0, of: 2 }, true)).toBe("No reply yet");
    expect(repliesText({ replied: 2, of: 2 }, false)).toBe("2 of 2 events");
  });

  it("names the next window in the viewer's own time, and nothing when there is no wait", () => {
    const now = new Date("2027-01-12T10:00:00Z");
    expect(windowText("2027-01-13T04:00:00Z", now, "UTC")).toBe("Tomorrow, after 4:00 AM");
    expect(windowText("2027-01-12T18:30:00Z", now, "UTC")).toBe("Today, after 6:30 PM");
    expect(windowText("2027-01-15T04:00:00Z", now, "UTC")).toBe("15 Jan, after 4:00 AM");
    expect(windowText("2027-01-12T09:00:00Z", now, "UTC")).toBeNull();
    expect(windowText(null, now)).toBeNull();
  });
});

describe("the preview's sample guest", () => {
  const guest = (id: string, extra: Partial<GuestItem> = {}) =>
    ({
      id,
      email: `${id}@example.com`,
      eventIds: ["e"],
      rsvp: { replied: 0, of: 1 },
      ...extra,
    }) as GuestItem;
  const pages =
    (...list: GuestItem[][]) =>
    async (cursor?: string) => {
      const at = Number(cursor ?? 0);
      return { items: list[at]!, ...(at + 1 < list.length ? { nextCursor: String(at + 1) } : {}) };
    };

  it("reads past pages where nobody has both an email and an event", async () => {
    const found = await findSampleGuest(
      pages([guest("a", { email: undefined }), guest("b", { eventIds: [] })], [guest("c")]),
    );
    expect(found).toEqual({ id: "c" });
  });

  it("skips guests who have answered everything when the list is those who have not", async () => {
    const list = pages([guest("a", { rsvp: { replied: 1, of: 1 } }), guest("b")]);
    expect(await findSampleGuest(list, "not_replied")).toEqual({ id: "b" });
    expect(await findSampleGuest(list)).toEqual({ id: "a" });
  });

  it("tells a failed load apart from nobody to show", async () => {
    expect(await findSampleGuest(pages([]))).toEqual({});
    expect(await findSampleGuest(async () => undefined)).toEqual({ failed: true });
  });

  it("asks the API only for the chosen recipient list", () => {
    expect(sampleGuestQuery(undefined)).toBe("limit=100");
    expect(sampleGuestQuery("not_yet", "e1", "c")).toBe(
      "limit=100&eventId=e1&inviteStatus=not_emailed&cursor=c",
    );
    expect(sampleGuestQuery("not_replied", "e1")).toBe(
      "limit=100&eventId=e1&rsvpStatus=not_replied",
    );
    expect(sampleGuestQuery("not_replied")).toBe("limit=100");
  });
});
