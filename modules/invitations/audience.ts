import "server-only";
import type { Types } from "mongoose";
import { ApiError } from "@/lib/errors";
import { toObjectId } from "@/lib/ids";
import { Event } from "@/modules/events/model";
import { Guest } from "@/modules/guests/model";
import { Rsvp } from "@/modules/rsvp/model";
import type { SendKind } from "./model";
import type { StartSendInput } from "./schema";

// Who a send would email. One place decides it, for both starting a send and the counts the send
// drawer shows beforehand, so what the drawer promises is exactly what Start does.

export type GuestFilter = NonNullable<StartSendInput["guestFilter"]>;
export type AudienceGuest = {
  _id: Types.ObjectId;
  email?: string | null;
  eventIds: Types.ObjectId[];
};

/** The events a send covers: the ones asked for (all must be this wedding's), else every event. */
export async function resolveEventIds(
  wid: Types.ObjectId,
  asked?: string[],
): Promise<Types.ObjectId[]> {
  const weddingEvents = await Event.find({ weddingId: wid }).select("_id").lean();
  const known = new Set(weddingEvents.map((e) => String(e._id)));
  let eventIds: Types.ObjectId[];
  if (asked) {
    const unique = [...new Set(asked.map((id) => String(toObjectId(id))))];
    if (unique.some((id) => !known.has(id))) {
      throw new ApiError("VALIDATION_FAILED", undefined, {
        fields: { eventIds: "Choose events from this wedding." },
      });
    }
    eventIds = unique.map((id) => toObjectId(id));
  } else {
    eventIds = weddingEvents.map((e) => e._id);
  }
  if (eventIds.length === 0) {
    throw new ApiError("VALIDATION_FAILED", undefined, {
      fields: { eventIds: "Add an event first." },
    });
  }
  return eventIds;
}

/**
 * The guests a send of this kind would reach, with or without an email address: those invited to
 * at least one of the events, narrowed by the filter. A reminder keeps only guests who have not
 * answered at least one of the chosen events.
 */
export async function findAudience(
  wid: Types.ObjectId,
  kind: SendKind,
  eventIds: Types.ObjectId[],
  f?: GuestFilter,
): Promise<AudienceGuest[]> {
  const filter: Record<string, unknown> = { weddingId: wid, eventIds: { $in: eventIds } };
  if (f?.guestIds) filter._id = { $in: f.guestIds.map((id) => toObjectId(id)) };
  if (f?.inviteStatus === "opened") filter.inviteOpenedAt = { $exists: true };
  if (f?.inviteStatus === "sent") {
    filter.lastInviteSentAt = { $exists: true };
    filter.inviteOpenedAt = { $exists: false };
  }
  if (f?.inviteStatus === "not_emailed") filter.lastInviteSentAt = { $exists: false };
  if (f?.inviteStatus === "not_sent") {
    filter.lastInviteSentAt = { $exists: false };
    filter.inviteOpenedAt = { $exists: false };
  }
  let guests = (await Guest.find(filter)
    .select("email eventIds")
    .sort({ name: 1, _id: 1 })
    .collation({ locale: "en", strength: 2 })
    .lean()) as AudienceGuest[];

  // "Not replied" (always for a reminder): some chosen event of theirs has no answer yet.
  if (kind === "reminder" || f?.rsvpStatus === "not_replied") {
    const answered = await Rsvp.find({
      weddingId: wid,
      eventId: { $in: eventIds },
      guestId: { $in: guests.map((g) => g._id) },
    })
      .select("guestId eventId")
      .lean();
    const done = new Set(answered.map((a) => `${a.guestId}:${a.eventId}`));
    const chosen = new Set(eventIds.map(String));
    guests = guests.filter((g) =>
      g.eventIds.some((e) => chosen.has(String(e)) && !done.has(`${g._id}:${e}`)),
    );
  }
  return guests;
}

export type AudienceCount = { recipients: number; skippedNoEmail: number };

const count = (guests: AudienceGuest[]): AudienceCount => {
  const withEmail = guests.filter((g) => !!g.email).length;
  return { recipients: withEmail, skippedNoEmail: guests.length - withEmail };
};

export type AudienceCounts = {
  /** An invitation to everyone who has not been sent one. */
  notYetInvited: AudienceCount;
  /** A reminder to everyone with an unanswered event. */
  notReplied: AudienceCount;
  /** For the guests the member ticked, under the chosen kind. Only when guestIds were given. */
  chosen?: AudienceCount;
};

/** What the send drawer shows beside each recipient option. Nothing is sent or saved. */
export async function audienceCounts(
  wid: Types.ObjectId,
  input: { kind: SendKind; eventIds?: string[]; guestIds?: string[] },
): Promise<AudienceCounts> {
  const eventIds = await resolveEventIds(wid, input.eventIds);
  const [notYet, notReplied, chosen] = await Promise.all([
    findAudience(wid, "invite", eventIds, { inviteStatus: "not_emailed" }),
    findAudience(wid, "reminder", eventIds),
    input.guestIds
      ? findAudience(wid, input.kind, eventIds, { guestIds: input.guestIds })
      : Promise.resolve(undefined),
  ]);
  return {
    notYetInvited: count(notYet),
    notReplied: count(notReplied),
    ...(chosen ? { chosen: count(chosen) } : {}),
  };
}
