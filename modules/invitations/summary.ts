import "server-only";
import { connectDb } from "@/lib/db";
import { toObjectId } from "@/lib/ids";
import { Event } from "@/modules/events/model";
import { Guest } from "@/modules/guests/model";
import { rsvpCountsByEvent, rsvpOverall } from "@/modules/rsvp/counts";
import { isRsvpOpen } from "@/modules/rsvp/service";
import { Wedding } from "@/modules/weddings/model";
import { InvitationSend } from "./model";

// The numbers on the Invitations page. They come from the one counting module (modules/rsvp), so
// they always agree with the dashboard and the Guests page.

export type InvitationSummary = {
  /** Every guest of the wedding, for the "add guests first" empty state. */
  guests: number;
  /** Guests invited to at least one event. */
  invited: number;
  /** Guests an invitation email was sent to. */
  sent: number;
  /** Guests who answered at least one event (attending or declined). */
  replied: number;
  /** Invited guests who have answered nothing. */
  notReplied: number;
  weddingDate: string;
  rsvpCutoffDate: string | null;
  rsvpOpen: boolean;
  /** Whether any send has ever finished (the dashboard checklist uses the same fact). */
  anySendCompleted: boolean;
  events: {
    id: string;
    name: string;
    date: string;
    time: string;
    invited: number;
    attending: number;
    /** People coming. */
    headcount: number;
    declined: number;
    notReplied: number;
  }[];
};

export async function invitationSummary(weddingId: string): Promise<InvitationSummary> {
  await connectDb();
  const wid = toObjectId(weddingId);
  const [wedding, events, overall, byEvent, guests, sent, completed] = await Promise.all([
    Wedding.findById(wid).select("weddingDate rsvpCutoffDate").lean(),
    Event.find({ weddingId: wid })
      .select("name date time")
      .sort({ date: 1, time: 1, _id: 1 })
      .lean(),
    rsvpOverall(wid),
    rsvpCountsByEvent(wid),
    Guest.countDocuments({ weddingId: wid }),
    Guest.countDocuments({ weddingId: wid, lastInviteSentAt: { $exists: true } }),
    InvitationSend.exists({ weddingId: wid, status: "completed" }),
  ]);
  const zero = { invited: 0, attending: 0, declined: 0, notReplied: 0, headcount: 0 };
  return {
    guests,
    invited: overall.invited,
    sent,
    replied: overall.attending + overall.declined,
    notReplied: overall.notReplied,
    weddingDate: wedding?.weddingDate ?? "",
    rsvpCutoffDate: wedding?.rsvpCutoffDate ?? null,
    rsvpOpen: isRsvpOpen(wedding?.rsvpCutoffDate),
    anySendCompleted: !!completed,
    events: events.map((e) => ({
      id: String(e._id),
      name: e.name,
      date: e.date,
      time: e.time,
      ...(byEvent.get(String(e._id)) ?? zero),
    })),
  };
}
