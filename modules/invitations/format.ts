import { formatDayMonth, todayIST } from "@/lib/dates";
import { cleanSearchText } from "@/lib/text";
import type { GuestItem } from "@/modules/guests/types";
import type { SendKind } from "./kinds";
import type { SendView } from "./service";

// Wording and small calculations for the Invitations page. Browser-safe: no server-only imports, so
// the page and the tests share them.

// ---- tabs of the guest status list ----

export const TABS = ["all", "not_sent", "sent_no_reply", "replied"] as const;
export type Tab = (typeof TABS)[number];

export const TAB_LABELS: Record<Tab, string> = {
  all: "All",
  not_sent: "Not sent",
  sent_no_reply: "Sent, no reply",
  replied: "Replied",
};

/** The GET /api/guests filters for a tab. */
export function tabFilter(tab: Tab): { inviteStatus?: string; replyStatus?: string } {
  switch (tab) {
    case "not_sent":
      return { inviteStatus: "not_emailed" };
    case "sent_no_reply":
      return { inviteStatus: "emailed", replyStatus: "none" };
    case "replied":
      return { replyStatus: "replied" };
    default:
      return {};
  }
}

/** Guests per page of the status list. */
export const STATUS_PAGE_SIZE = 25;

export type StatusFilters = { tab: Tab; q: string };

type Params = { get(name: string): string | null };

/** The page's filters from the address bar. Unknown values are ignored. */
export function parseStatusFilters(params: Params): StatusFilters {
  const tab = params.get("tab");
  return {
    tab: (TABS as readonly string[]).includes(tab ?? "") ? (tab as Tab) : "all",
    q: cleanSearchText(params.get("q") ?? "", 100),
  };
}

/** The address-bar form of the filters; defaults are left out. */
export function statusFiltersToQuery(filters: StatusFilters): string {
  const params = new URLSearchParams();
  if (filters.tab !== "all") params.set("tab", filters.tab);
  if (filters.q.trim()) params.set("q", filters.q.trim());
  return params.toString();
}

/** The query string for GET /api/guests, for one page of the status list. */
export function statusListQuery(filters: StatusFilters, limit: number, cursor?: string): string {
  const params = new URLSearchParams({ limit: String(limit) });
  for (const [key, value] of Object.entries(tabFilter(filters.tab))) params.set(key, value);
  if (filters.q.trim()) params.set("q", filters.q.trim());
  if (cursor) params.set("cursor", cursor);
  return params.toString();
}

// ---- whose email the preview shows ----

/** The drawer's recipient list the sample guest must belong to. Left out: any guest. */
export type SampleAudience = "not_yet" | "not_replied";

export const NO_SAMPLE = "Add a guest with an email address to see a preview.";
export const NO_SAMPLE_IN_LIST = "No guest in this list has an email address and an event.";
export const PREVIEW_FAILED = "We couldn’t load the preview. Please try again.";

/** The query string for GET /api/guests, for one page of possible sample guests. */
export function sampleGuestQuery(
  audience: SampleAudience | undefined,
  eventId?: string,
  cursor?: string,
): string {
  const params = new URLSearchParams({ limit: "100" });
  if (eventId) params.set("eventId", eventId);
  if (audience === "not_yet") params.set("inviteStatus", "not_emailed");
  // The API filters by reply only within one event; across all of them the rows are checked here.
  if (audience === "not_replied" && eventId) params.set("rsvpStatus", "not_replied");
  if (cursor) params.set("cursor", cursor);
  return params.toString();
}

/**
 * The first guest, by name, whose email can be previewed. Reads on page by page, because the first
 * pages of an imported list may hold nobody with an email. `failed` means a page did not load.
 */
export async function findSampleGuest(
  fetchPage: (cursor?: string) => Promise<{ items: GuestItem[]; nextCursor?: string } | undefined>,
  audience?: SampleAudience,
): Promise<{ id?: string; failed?: true }> {
  let cursor: string | undefined;
  do {
    const page = await fetchPage(cursor);
    if (!page) return { failed: true };
    const found = page.items.find(
      (g) =>
        g.email &&
        g.eventIds.length > 0 &&
        (audience !== "not_replied" || g.rsvp.replied < g.rsvp.of),
    );
    if (found) return { id: found.id };
    cursor = page.nextCursor;
  } while (cursor);
  return {};
}

// ---- one guest's row ----

export type InvitationChip = {
  label: string;
  tone: "sent" | "not_sent" | "no_email";
  /** Hover text: when the guest opened their link. Never says "read". */
  title?: string;
};

const dayOf = (iso: string) => formatDayMonth(todayIST(new Date(iso)));

/** "Sent 12 Jan", "Not sent", or "No email" (muted error style). */
export function invitationChip(
  guest: Pick<GuestItem, "email" | "lastInviteSentAt" | "inviteOpenedAt">,
): InvitationChip {
  if (!guest.email) return { label: "No email", tone: "no_email" };
  // A link shared by hand can be opened before any email went out: still "Not sent".
  const opened = guest.inviteOpenedAt
    ? { title: `Opened the link on ${dayOf(guest.inviteOpenedAt)}` }
    : {};
  if (!guest.lastInviteSentAt) return { label: "Not sent", tone: "not_sent", ...opened };
  return { label: `Sent ${dayOf(guest.lastInviteSentAt)}`, tone: "sent", ...opened };
}

/**
 * "3 of 3 events" or "No reply yet". On the Invitations list a guest no invitation has gone to
 * shows a dash instead of "No reply yet" (pass `invitationSent: false`).
 */
export function repliesText(rsvp: { replied: number; of: number }, invitationSent = true): string {
  if (rsvp.of === 0 || (!invitationSent && rsvp.replied === 0)) return "—";
  return rsvp.replied > 0 ? `${rsvp.replied} of ${rsvp.of} events` : "No reply yet";
}

// ---- the table of replies by event ----

/** Width of the thin progress bar: answers (yes or no) out of the guests invited, 0 to 100. */
export function repliesBar(counts: {
  invited: number;
  attending: number;
  declined: number;
}): number {
  if (counts.invited <= 0) return 0;
  return Math.min(100, Math.round(((counts.attending + counts.declined) / counts.invited) * 100));
}

// ---- the send ----

export function isUnfinished(send: Pick<SendView, "status">): boolean {
  return send.status === "in_progress" || send.status === "paused_daily_limit";
}

/** Guests the send has dealt with (emailed or failed). */
export const handled = (send: Pick<SendView, "sent" | "failed">) => send.sent + send.failed;

/** Guests still waiting for their email. */
export const waiting = (send: Pick<SendView, "total" | "sent" | "failed">) =>
  Math.max(0, send.total - handled(send));

/** Whole number, 0 to 100. */
export function progressPercent(send: Pick<SendView, "total" | "sent" | "failed">): number {
  if (send.total <= 0) return 0;
  return Math.min(100, Math.floor((handled(send) / send.total) * 100));
}

/** "Send in progress. 120 of 396 sent." */
export function progressBanner(send: Pick<SendView, "total" | "sent" | "failed">): string {
  return `Send in progress. ${handled(send)} of ${send.total} sent.`;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "Send 84 invitations", "Send 1 reminder". */
export function sendLabel(kind: SendKind, count: number): string {
  return `Send ${plural(count, kind === "invite" ? "invitation" : "reminder", kind === "invite" ? "invitations" : "reminders")}`;
}

/** "About 84 emails. Your daily limit is 90." */
export function aboutEmails(count: number, cap: number): string {
  return `About ${plural(count, "email", "emails")}. Your daily limit is ${cap}.`;
}

/** "12 guests have no email and will be skipped." */
export function noEmailNote(count: number): string {
  return count === 1
    ? "1 guest has no email and will be skipped."
    : `${count} guests have no email and will be skipped.`;
}

/** The result line: "2 emails could not be sent and 12 guests have no email." Null when nothing to say. */
export function finishedNote(failed: number, noEmail: number): string | null {
  const parts: string[] = [];
  if (failed > 0) parts.push(`${plural(failed, "email", "emails")} could not be sent`);
  if (noEmail > 0) parts.push(`${plural(noEmail, "guest has", "guests have")} no email`);
  return parts.length ? `${parts.join(" and ")}.` : null;
}

/** What went wrong with a failed guest, in plain words. Never the provider's own text. */
export function failureText(reason: string): string {
  switch (reason) {
    case "no_email":
      return "No email address";
    case "rejected":
      return "The mail server rejected the address";
    default:
      return "Could not be sent";
  }
}

/** The most recent send, when it finished with failures and no other send is unfinished. */
export function lastFailedSend(sends: SendView[]): SendView | null {
  if (sends.some(isUnfinished)) return null;
  const latest = sends[0];
  return latest && latest.status === "completed" && latest.failed > 0 ? latest : null;
}

/** "2 emails could not be sent". */
export function couldNotSend(count: number): string {
  return count === 1 ? "1 email could not be sent" : `${count} emails could not be sent`;
}

/** The question before cancelling: what stops, and what stays. */
export function cancelWarning(send: Pick<SendView, "kind" | "total" | "sent" | "failed">): string {
  const left = waiting(send);
  const noun = send.kind === "reminder" ? "reminder" : "invitation";
  const unsent = `${left} ${left === 1 ? noun : `${noun}s`} will not be sent.`;
  return `${unsent} Emails already sent stay sent, and you can start a new send afterwards.`;
}

/** Why Send is off when the chosen guests would get nothing, and none is merely without email. */
export function nothingToSendNote(kind: SendKind, chosen: number): string {
  const who = chosen === 1 ? "This guest" : "The chosen guests";
  const has = chosen === 1 ? "has" : "have";
  if (kind === "reminder") return `${who} ${has} nothing left to answer for these events.`;
  return `${who} ${chosen === 1 ? "isn’t" : "aren’t"} invited to any of these events yet.`;
}

// ---- the daily limit ----

/** "Daily limit reached. Resume tomorrow." */
export const LIMIT_TITLE = "Daily limit reached. Resume tomorrow.";

/** "invitation(s)" or "reminder(s)" for a count, by the kind of send. */
const what = (kind: SendKind, n: number) =>
  kind === "reminder"
    ? n === 1
      ? "reminder"
      : "reminders"
    : n === 1
      ? "invitation"
      : "invitations";

export function limitLine(used: number, waitingCount: number, kind: SendKind = "invite"): string {
  return `${plural(used, "email was", "emails were")} sent in the last 24 hours. ${waitingCount} ${what(kind, waitingCount)} ${waitingCount === 1 ? "is" : "are"} waiting.`;
}

/** "5 invitations are still waiting. Come back tomorrow and press Resume." */
export function stillWaitingLine(waitingCount: number, kind: SendKind = "invite"): string {
  return `${waitingCount} ${what(kind, waitingCount)} ${waitingCount === 1 ? "is" : "are"} still waiting. Come back tomorrow and press Resume.`;
}

/**
 * "You can resume after 9:30 AM." in the viewer's own time zone, with the day when it is not
 * today ("tomorrow", or the date). Worked out from the API's `resumeAt`, never a fixed time.
 */
export function resumeAfterText(
  resumeAt: string | null,
  now: Date = new Date(),
  timeZone?: string,
): string {
  if (!resumeAt) return "You can resume now.";
  const at = new Date(resumeAt);
  if (at.getTime() <= now.getTime()) return "You can resume now.";
  const zone = timeZone ? { timeZone } : {};
  const time = at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", ...zone });
  const key = (d: Date) => d.toLocaleDateString("en-CA", zone);
  const today = key(now);
  const tomorrow = key(new Date(now.getTime() + 24 * 3_600_000));
  const day = key(at);
  if (day === today) return `You can resume after ${time}.`;
  if (day === tomorrow) return `You can resume after ${time} tomorrow.`;
  const date = at.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...zone });
  return `You can resume after ${time} on ${date}.`;
}

export const WINDOW_LABEL = "Next transmission window opens:";

/**
 * "Tomorrow, after 9:30 AM" in the viewer's own time zone ("Today, …" or "15 Jan, …"). Null when
 * there is nothing to wait for.
 */
export function windowText(
  resumeAt: string | null,
  now: Date = new Date(),
  timeZone?: string,
): string | null {
  if (!resumeAt) return null;
  const at = new Date(resumeAt);
  if (at.getTime() <= now.getTime()) return null;
  const zone = timeZone ? { timeZone } : {};
  const time = at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", ...zone });
  const key = (d: Date) => d.toLocaleDateString("en-CA", zone);
  const day = key(at);
  if (day === key(now)) return `Today, after ${time}`;
  if (day === key(new Date(now.getTime() + 24 * 3_600_000))) return `Tomorrow, after ${time}`;
  return `${at.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...zone })}, after ${time}`;
}

/** Whether the limit has passed, so Resume can be pressed. */
export function canResumeNow(resumeAt: string | null, now: Date = new Date()): boolean {
  return !resumeAt || new Date(resumeAt).getTime() <= now.getTime();
}

// ---- a cancelled send ----

/** "20 invitations were sent before it stopped. 32 guests were not emailed." */
export function cancelledLine(sent: number, notEmailed: number, kind: SendKind): string {
  const noun = kind === "reminder" ? "reminder" : "invitation";
  return `${plural(sent, `${noun} was`, `${noun}s were`)} sent before it stopped. ${plural(notEmailed, "guest was", "guests were")} not emailed.`;
}

// ---- the provider's own limit ----

export const PROVIDER_LIMIT_TITLE = "The email service\u2019s limit is reached.";
export const PROVIDER_LIMIT_BODY =
  "Our own daily limit still has room, but the email provider has used up its allowance for the day or the month. We cannot tell when it reopens: try Resume later, and check the provider\u2019s dashboard if it keeps happening.";

// ---- the cut-off ----

/** "The RSVP cut-off has passed. Change the cut-off to send again." The middle part is a link. */
export const CUTOFF_LEAD = "The RSVP cut-off has passed.";
export const CUTOFF_LINK = "Change the cut-off";
export const CUTOFF_TAIL = " to send again.";
export const CUTOFF_PASSED = `${CUTOFF_LEAD} ${CUTOFF_LINK}${CUTOFF_TAIL}`;

/** The sending card, when the cut-off passed while a send was waiting. */
export const CUTOFF_STOPPED =
  "The RSVP cut-off has passed, so nothing more was sent. Change the cut-off, then press Resume.";

// ---- waiting for the email service ----

export const WAITING_TITLE = "Paused, retrying shortly";
export const WAITING_BODY =
  "The email service asked us to slow down. Nothing is lost; sending carries on by itself.";
export const SETUP_BODY =
  "The email settings need attention. Nothing was lost; ask whoever runs the site to check them.";
