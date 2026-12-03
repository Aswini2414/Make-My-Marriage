"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { Select } from "@/components/form/Select";
import { getJson, postJson } from "@/lib/api-client";
import { formatShortDate } from "@/lib/dates";
import { Drawer } from "@/components/ui/Drawer";
import type { GuestItem, GuestList } from "@/modules/guests/types";
import {
  aboutEmails,
  CUTOFF_LEAD,
  CUTOFF_LINK,
  CUTOFF_TAIL,
  noEmailNote,
  nothingToSendNote,
  sendLabel,
} from "@/modules/invitations/format";
import type { SendKind } from "@/modules/invitations/kinds";
import type { AudienceCounts } from "@/modules/invitations/audience";
import type { Quota, SendView } from "@/modules/invitations/service";
import type { InvitationSummary } from "@/modules/invitations/summary";
import { EmailPreview } from "./EmailPreview";

export type StartedSend = SendView & { skippedNoEmail: number };

type Props = {
  summary: InvitationSummary;
  quota: Quota;
  initialKind?: SendKind;
  /** "Send again" from a guest's row: the drawer opens with just this guest chosen. */
  guest?: { id: string; name: string };
  onClose: () => void;
  onStarted: (send: StartedSend) => void;
  /** Closes the drawer and moves to the cut-off card. */
  onChangeCutoff: () => void;
};

type Recipients = "not_yet" | "not_replied" | "chosen";
type Scope = "all" | "one";

const heading = "block text-[11px] font-semibold tracking-wider text-ink-secondary uppercase";
const optionBase = "flex items-start gap-3 rounded-card border p-3.5 transition-colors";

/** The count beside the chosen recipient list, as in the design. */
function CountPill({ count }: { count: number }) {
  return (
    <span className="shrink-0 rounded-full bg-lilac px-2 py-0.5 text-[11px] font-medium text-plum">
      {count} {count === 1 ? "guest" : "guests"}
    </span>
  );
}

function optionClass(selected: boolean, disabled = false) {
  return `${optionBase} ${
    selected ? "border-plum bg-plum/5" : "border-border bg-surface hover:border-plum/40"
  } ${disabled ? "cursor-default opacity-60" : "cursor-pointer"}`;
}

/** The send drawer: Invitation or Reminder, which events, who gets it, and the live numbers. */
export function SendDrawer({
  summary,
  quota,
  initialKind = "invite",
  guest,
  onClose,
  onStarted,
  onChangeCutoff,
}: Props) {
  const [kind, setKind] = useState<SendKind>(initialKind);
  const [scope, setScope] = useState<Scope>("all");
  const [eventId, setEventId] = useState("");
  const [recipients, setRecipients] = useState<Recipients>(
    guest ? "chosen" : initialKind === "reminder" ? "not_replied" : "not_yet",
  );
  const [chosen, setChosen] = useState<Map<string, string>>(
    new Map(guest ? [[guest.id, guest.name]] : []),
  );
  const [search, setSearch] = useState("");
  // The guests listed, and the search and event they answer. No items: that search failed.
  const [results, setResults] = useState<{ key: string; items?: GuestItem[] }>();
  const [searchAttempt, setSearchAttempt] = useState(0);
  // The numbers, and the selection they were counted for.
  const [counted, setCounted] = useState<{ key: string; data?: AudienceCounts; error?: string }>();
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<string>();
  const [starting, setStarting] = useState(false);
  const [preview, setPreview] = useState(false);
  const latestCounts = useRef(0);

  const reminder = kind === "reminder";
  const eventReady = scope === "all" || !!eventId;
  const eventIds = scope === "one" && eventId ? [eventId] : undefined;
  const chosenIds = [...chosen.keys()];
  const chosenKey = chosenIds.join(",");
  const selection = `${kind}|${eventIds?.[0] ?? ""}|${chosenKey}`;
  // Numbers for an earlier selection are never shown, and never allow Send.
  const current = eventReady && counted?.key === selection ? counted : undefined;
  const counts = current?.data;

  function pickKind(next: SendKind) {
    setKind(next);
    setError(undefined);
    // The default list follows the kind; "choose guests" stays as it is.
    setRecipients((r) => (r === "chosen" ? r : next === "reminder" ? "not_replied" : "not_yet"));
  }

  // Live numbers from the server: the same rules Start will use. Answers that arrive after a
  // newer request was made are dropped.
  useEffect(() => {
    if (!eventReady) return;
    const id = ++latestCounts.current;
    const timer = setTimeout(async () => {
      const res = await postJson<AudienceCounts>("/api/invitations/audience", {
        kind,
        ...(eventIds ? { eventIds } : {}),
        ...(chosenIds.length ? { guestIds: chosenIds } : {}),
      });
      if (id !== latestCounts.current) return;
      setCounted(
        res.ok ? { key: selection, data: res.data } : { key: selection, error: res.error.message },
      );
    }, 150);
    return () => clearTimeout(timer);
    // eventIds and chosenIds are derived from the values in the list below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selection, eventReady, attempt]);

  // The searchable checklist of guests. Results for an earlier search or event are never shown.
  const searchKey = `${eventIds?.[0] ?? ""}|${search.trim()}`;
  const listed = results?.key === searchKey ? results : undefined;
  const found = listed?.items ?? [];
  useEffect(() => {
    if (recipients !== "chosen") return;
    let live = true;
    const timer = setTimeout(async () => {
      const params = new URLSearchParams({ limit: "20" });
      if (search.trim()) params.set("q", search.trim());
      if (eventIds) params.set("eventId", eventIds[0]!);
      const res = await getJson<GuestList>(`/api/guests?${params}`);
      if (live) setResults({ key: searchKey, items: res.ok ? res.data.items : undefined });
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // eventIds and search are what searchKey is made of.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recipients, searchKey, searchAttempt]);

  const picked =
    recipients === "not_yet"
      ? counts?.notYetInvited
      : recipients === "not_replied"
        ? counts?.notReplied
        : counts?.chosen;
  // The preview shows someone from the list this send goes to: a ticked guest only when choosing.
  const previewGuest = recipients === "chosen" ? chosenIds[0] : undefined;
  const previewAudience = recipients === "chosen" ? undefined : recipients;
  const count = picked?.recipients ?? 0;
  const skipped = picked?.skippedNoEmail ?? 0;
  const cutoffPassed = !summary.rsvpOpen;
  const counting = eventReady && !current;
  const canSend = !!counts && count > 0 && eventReady && !cutoffPassed && !starting;

  async function start() {
    if (!canSend) return;
    setStarting(true);
    setError(undefined);
    const res = await postJson<{ send: StartedSend }>("/api/invitations/sends", {
      kind,
      ...(eventIds ? { eventIds } : {}),
      guestFilter:
        recipients === "not_yet"
          ? { inviteStatus: "not_emailed" }
          : recipients === "not_replied"
            ? { rsvpStatus: "not_replied" }
            : { guestIds: chosenIds },
    });
    setStarting(false);
    if (res.ok) return onStarted(res.data.send);
    const f = res.error.fields;
    setError(
      res.error.code === "SEND_IN_PROGRESS"
        ? "A send is already in progress or waiting for tomorrow. Resume it from the banner at the top of the page."
        : (f?.kind ?? f?.guestFilter ?? f?.eventIds ?? res.error.message),
    );
  }

  const radio = (name: string, checked: boolean, onChange: () => void, disabled = false) => (
    <input
      type="radio"
      name={name}
      checked={checked}
      disabled={disabled}
      onChange={onChange}
      className="mt-0.5 size-4 accent-plum"
    />
  );

  return (
    <Drawer
      width="wide"
      onClose={onClose}
      title={
        <>
          Send <span className="italic">{reminder ? "reminders" : "invitations"}</span>
        </>
      }
      footer={
        <div className="space-y-3">
          {cutoffPassed ? (
            <p role="alert" className="text-xs text-error">
              {CUTOFF_LEAD}{" "}
              <button
                type="button"
                onClick={onChangeCutoff}
                className="font-medium underline underline-offset-2"
              >
                {CUTOFF_LINK}
              </button>
              {CUTOFF_TAIL}
            </p>
          ) : (
            error && (
              <p role="alert" className="text-xs text-error">
                {error}
              </p>
            )
          )}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 px-2 text-xs font-medium text-ink-secondary hover:text-ink"
            >
              Cancel
            </button>
            <Button size="md" onClick={start} disabled={!canSend}>
              {starting ? "Starting…" : counting ? "Counting…" : sendLabel(kind, count)}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-6">
        {quota.devRedirect && (
          <p className="rounded-input border border-champagne/50 bg-champagne-tint p-3 text-xs text-ink">
            Development mode: emails go to <strong>{quota.devRedirect}</strong> only.
          </p>
        )}

        <div>
          <span className={`${heading} mb-2`} id="kind-label">
            Message type
          </span>
          <div
            role="radiogroup"
            aria-labelledby="kind-label"
            className="grid grid-cols-2 gap-1 rounded-full border border-border bg-ivory p-1"
          >
            {(["invite", "reminder"] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                onClick={() => pickKind(k)}
                className={`min-h-11 rounded-full text-xs transition-colors ${
                  kind === k
                    ? "bg-plum font-semibold text-surface"
                    : "font-medium text-ink-secondary hover:text-ink"
                }`}
              >
                {k === "invite" ? "Invitation" : "Reminder"}
              </button>
            ))}
          </div>
        </div>

        <fieldset className="space-y-3">
          <legend className={heading}>Events included</legend>
          <label className={optionClass(scope === "all")}>
            {radio("scope", scope === "all", () => setScope("all"))}
            <span>
              <span className="block text-xs font-semibold text-ink">
                All events each guest is invited to
              </span>
              <span className="mt-0.5 block text-[11px] text-ink-secondary">
                {reminder
                  ? "Reminds guests about the events they haven’t answered yet."
                  : "Each guest gets their personal link and the details of every event they are invited to."}
              </span>
            </span>
          </label>
          <label className={optionClass(scope === "one")}>
            {radio("scope", scope === "one", () => setScope("one"))}
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold text-ink">Only one event</span>
              {scope === "one" && (
                <span className="mt-2 block">
                  <Select
                    id="send-event"
                    label={<span className="sr-only">Event</span>}
                    value={eventId}
                    onChange={(e) => setEventId(e.target.value)}
                    placeholder="Select an event…"
                    options={summary.events.map((e) => ({
                      value: e.id,
                      label: `${e.name} (${formatShortDate(e.date)})`,
                    }))}
                  />
                </span>
              )}
            </span>
          </label>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className={heading}>Recipient list</legend>
          <label className={optionClass(recipients === "not_yet", reminder)}>
            {radio(
              "recipients",
              recipients === "not_yet",
              () => setRecipients("not_yet"),
              reminder,
            )}
            <span className="flex flex-1 items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink">
                Everyone not yet invited{counts ? ` (${counts.notYetInvited.recipients})` : ""}
              </span>
              {reminder && (
                <span className="text-[11px] text-ink-secondary">Initial send only</span>
              )}
              {recipients === "not_yet" && counts && (
                <CountPill count={counts.notYetInvited.recipients} />
              )}
            </span>
          </label>
          <label className={optionClass(recipients === "not_replied", !reminder)}>
            {radio(
              "recipients",
              recipients === "not_replied",
              () => setRecipients("not_replied"),
              !reminder,
            )}
            <span className="flex flex-1 items-start justify-between gap-2">
              <span>
                <span className="block text-xs font-semibold text-ink">
                  Everyone who has not replied{counts ? ` (${counts.notReplied.recipients})` : ""}
                </span>
                {reminder && (
                  <span className="mt-1 block text-[11px] text-ink-secondary">
                    Reminder emails go only to guests who have not answered for at least one of
                    their events.
                  </span>
                )}
              </span>
              {!reminder && <span className="text-[11px] text-ink-secondary">Reminder only</span>}
              {recipients === "not_replied" && counts && (
                <CountPill count={counts.notReplied.recipients} />
              )}
            </span>
          </label>
          <div className={optionClass(recipients === "chosen")}>
            <label className="flex flex-1 cursor-pointer items-start gap-3">
              {radio("recipients", recipients === "chosen", () => setRecipients("chosen"))}
              <span className="text-xs font-semibold text-ink">
                Choose guests{chosen.size ? ` (${chosen.size} chosen)` : ""}
              </span>
            </label>
          </div>
          {recipients === "chosen" && (
            <div className="space-y-2 rounded-card border border-border p-3">
              <input
                type="search"
                aria-label="Filter guests by name"
                placeholder="Filter by name or household…"
                autoComplete="off"
                maxLength={100}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-12 w-full rounded-input border border-border bg-ivory px-3 text-xs text-ink focus:border-plum focus:ring-[3px] focus:ring-plum/12 focus:outline-none"
              />
              <ul className="max-h-52 space-y-0.5 overflow-y-auto">
                {found.map((g) => (
                  <li key={g.id}>
                    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-input px-2 text-xs text-ink hover:bg-lilac/50">
                      <input
                        type="checkbox"
                        className="size-4 accent-plum"
                        checked={chosen.has(g.id)}
                        onChange={(e) =>
                          setChosen((c) => {
                            const next = new Map(c);
                            if (e.target.checked) next.set(g.id, g.name);
                            else next.delete(g.id);
                            return next;
                          })
                        }
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {g.name}
                        {g.household ? (
                          <span className="text-ink-secondary"> ({g.household})</span>
                        ) : null}
                      </span>
                      {!g.email && <span className="text-[11px] text-error">No email</span>}
                    </label>
                  </li>
                ))}
                {!listed ? (
                  <li className="px-2 py-3 text-center text-xs text-ink-secondary">Searching…</li>
                ) : !listed.items ? (
                  <li role="alert" className="px-2 py-3 text-center text-xs text-error">
                    We couldn’t load the guests.{" "}
                    <button
                      type="button"
                      onClick={() => {
                        setResults(undefined);
                        setSearchAttempt((a) => a + 1);
                      }}
                      className="font-medium underline underline-offset-2"
                    >
                      Try again
                    </button>
                  </li>
                ) : (
                  found.length === 0 && (
                    <li className="px-2 py-3 text-center text-xs text-ink-secondary">
                      No guests found.
                    </li>
                  )
                )}
              </ul>
              {found.length >= 20 && (
                <p className="text-[11px] text-ink-secondary">
                  Showing the first 20. Search to find others; your ticks are kept.
                </p>
              )}
            </div>
          )}
        </fieldset>

        <div className="space-y-2">
          {recipients === "chosen" && chosen.size > 0 && counts && count === 0 && skipped === 0 && (
            <p
              role="status"
              className="rounded-input border border-error-border bg-error-bg p-3 text-xs text-error"
            >
              {nothingToSendNote(kind, chosen.size)}
            </p>
          )}
          {skipped > 0 && (
            <p className="rounded-input border border-error-border bg-error-bg p-3 text-xs text-error">
              {noEmailNote(skipped)}
            </p>
          )}
          {current?.error ? (
            <p role="alert" className="px-1 text-xs text-error">
              We couldn’t count the guests. {current.error}{" "}
              <button
                type="button"
                onClick={() => {
                  setCounted(undefined);
                  setAttempt((a) => a + 1);
                }}
                className="font-medium underline underline-offset-2"
              >
                Try again
              </button>
            </p>
          ) : (
            <p className="px-1 text-xs text-ink-secondary" aria-live="polite">
              {counting
                ? "Counting…"
                : counts
                  ? aboutEmails(count, quota.cap)
                  : `Your daily limit is ${quota.cap}.`}
            </p>
          )}
        </div>

        <div className="space-y-3 border-t border-border pt-4">
          <button
            type="button"
            onClick={() => setPreview((p) => !p)}
            aria-expanded={preview}
            className="min-h-11 text-xs font-medium text-plum hover:underline"
          >
            {preview ? "Hide preview" : "Preview email"}
          </button>
          {preview && (
            <EmailPreview
              // A new kind, guest or event is a new preview: nothing old stays on screen.
              key={`${kind}|${previewGuest ?? ""}|${previewAudience ?? ""}|${eventIds?.[0] ?? ""}`}
              kind={kind}
              guestId={previewGuest}
              audience={previewAudience}
              eventId={eventIds?.[0]}
            />
          )}
        </div>
      </div>
    </Drawer>
  );
}
