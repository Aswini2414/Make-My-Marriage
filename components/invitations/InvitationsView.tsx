"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { SendOutlineIcon } from "@/components/icons";
import { getJson } from "@/lib/api-client";
import type { GuestItem, GuestList } from "@/modules/guests/types";
import { copyWhenReady } from "@/modules/invitations/clipboard";
import {
  CUTOFF_LEAD,
  CUTOFF_LINK,
  CUTOFF_PASSED,
  CUTOFF_TAIL,
  isUnfinished,
  lastFailedSend,
  parseStatusFilters,
  progressBanner,
  SETUP_BODY,
  STATUS_PAGE_SIZE,
  type StatusFilters,
  statusFiltersToQuery,
  statusListQuery,
  type Tab,
} from "@/modules/invitations/format";
import type { SendKind } from "@/modules/invitations/kinds";
import type { Quota, SendView } from "@/modules/invitations/service";
import type { InvitationSummary } from "@/modules/invitations/summary";
import { CancelSendModal } from "./CancelSendModal";
import { CutoffCard } from "./CutoffCard";
import { EventReplies } from "./EventReplies";
import { GuestStatus } from "./GuestStatus";
import { InvitationsEmpty } from "./InvitationsEmpty";
import { LastFailures } from "./LastFailures";
import { RegenerateModal } from "./RegenerateModal";
import { SendDrawer, type StartedSend } from "./SendDrawer";
import { SendRunner } from "./SendRunner";
import { Stats } from "./Stats";

type Props = {
  initial: {
    summary: InvitationSummary;
    quota: Quota;
    /** False when the email settings are missing or wrong: everything but sending still works. */
    emailReady: boolean;
    /** The send that is not finished yet, if any. */
    activeSend: SendView | null;
    /** The last send, when it finished with failures. */
    lastFailed: SendView | null;
    list: GuestList;
    filters: StatusFilters;
  };
  /** Today in India, from the server. */
  today: string;
};

type Drawer = { kind: SendKind; guest?: { id: string; name: string } };

export function InvitationsView({ initial, today }: Props) {
  const [summary, setSummary] = useState(initial.summary);
  const [quota, setQuota] = useState(initial.quota);
  const [activeSend, setActiveSend] = useState(initial.activeSend);
  const [lastFailed, setLastFailed] = useState(initial.lastFailed);
  const [cancelling, setCancelling] = useState<SendView>();
  const { emailReady } = initial;
  const [list, setList] = useState(initial.list);
  const [filters, setFilters] = useState(initial.filters);
  const filtersRef = useRef(initial.filters);
  const [query, setQuery] = useState(initial.filters.q);
  // The cursors that reach each page: cursors[n] fetches page n + 1. Pages go forward by cursor.
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [listError, setListError] = useState<string>();
  const [drawer, setDrawer] = useState<Drawer>();
  const [runner, setRunner] = useState<{ send: SendView; skippedNoEmail?: number }>();
  const [regenerating, setRegenerating] = useState<{ id: string; name: string }>();
  const [notice, setNotice] = useState("");
  const latest = useRef(0);
  // The filters the rows in `list` answer, so rows and cursors are never kept under other filters.
  const shown = useRef<string | null>(statusFiltersToQuery(initial.filters));
  const searchTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const noticeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const opener = useRef<HTMLElement | null>(null);

  const say = useCallback((text: string) => {
    setNotice(text);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(""), 4000);
  }, []);
  useEffect(
    () => () => {
      clearTimeout(searchTimer.current);
      clearTimeout(noticeTimer.current);
    },
    [],
  );

  const loadPage = useCallback(
    async (next: StatusFilters, cursorList: (string | undefined)[], index: number) => {
      const id = ++latest.current;
      setLoading(true);
      setListError(undefined);
      const res = await getJson<GuestList>(
        `/api/guests?${statusListQuery(next, STATUS_PAGE_SIZE, cursorList[index])}`,
      );
      if (id !== latest.current) return;
      setLoading(false);
      if (!res.ok) {
        // A failed page of the same filters keeps what is on screen. After a new tab or search,
        // the old rows and their cursors belong to something else, so they go.
        if (shown.current !== statusFiltersToQuery(next)) {
          shown.current = null;
          setList({ items: [], total: 0 });
          setCursors([undefined]);
          setPage(1);
        }
        return setListError("We couldn’t load the guests. Please try again.");
      }
      shown.current = statusFiltersToQuery(next);
      const merged = [...cursorList];
      if (res.data.nextCursor) merged[index + 1] = res.data.nextCursor;
      setCursors(merged);
      setPage(index + 1);
      setList(res.data);
    },
    [],
  );

  /** Reads the numbers again after something changed them (a send, a cut-off, a new link). */
  const refresh = useCallback(async () => {
    const [s, q, sends] = await Promise.all([
      getJson<InvitationSummary>("/api/invitations/summary"),
      getJson<Quota>("/api/invitations/quota"),
      getJson<{ items: SendView[] }>("/api/invitations/sends"),
    ]);
    if (s.ok) setSummary(s.data);
    if (q.ok) setQuota(q.data);
    if (sends.ok) {
      setActiveSend(sends.data.items.find(isUnfinished) ?? null);
      setLastFailed(lastFailedSend(sends.data.items));
    }
    void loadPage(filtersRef.current, [undefined], 0);
  }, [loadPage]);

  function applyFilters(next: StatusFilters) {
    filtersRef.current = next;
    setFilters(next);
    const qs = statusFiltersToQuery(next);
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
    void loadPage(next, [undefined], 0);
  }

  // A client-side link to /invitations from elsewhere (the sidebar) while this page is open with a
  // tab or search: the page stays mounted, so the filters follow the address bar.
  const search = useSearchParams().toString();
  const seenSearch = useRef(search);
  useEffect(() => {
    if (seenSearch.current === search) return;
    seenSearch.current = search;
    const next = parseStatusFilters(new URLSearchParams(search));
    // The page's own address changes arrive here too, already applied.
    if (statusFiltersToQuery(next) === statusFiltersToQuery(filtersRef.current)) return;
    clearTimeout(searchTimer.current);
    filtersRef.current = next;
    setFilters(next);
    setQuery(next.q);
    void loadPage(next, [undefined], 0);
  }, [search, loadPage]);

  function changeQuery(text: string) {
    setQuery(text);
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      // The filters as they are when the timer fires: a tab may have changed since the keystroke.
      const current = filtersRef.current;
      const trimmed = text.trim();
      if (trimmed !== current.q) applyFilters({ ...current, q: trimmed });
    }, 300);
  }

  function changeTab(tab: Tab) {
    // Whatever has been typed goes with the new tab at once.
    clearTimeout(searchTimer.current);
    applyFilters({ tab, q: query.trim() });
  }

  async function copyLink(guest: GuestItem) {
    // The link goes straight to the clipboard. It is never shown, never put in the address bar,
    // and never kept in state.
    const result = await copyWhenReady(
      async () => {
        const res = await getJson<{ link: string }>(`/api/guests/${guest.id}/link`);
        return res.ok ? res.data.link : undefined;
      },
      navigator.clipboard,
      typeof ClipboardItem === "undefined" ? undefined : ClipboardItem,
    );
    say(
      result === "copied"
        ? "Link copied"
        : result === "unavailable"
          ? "We couldn’t get the link. Please try again."
          : "We couldn’t copy the link. Allow clipboard access and try again.",
    );
  }

  function openDrawer(next: Drawer) {
    if (!emailReady) return say(SETUP_BODY);
    opener.current = document.activeElement as HTMLElement | null;
    setDrawer(next);
  }
  function closeDrawer() {
    setDrawer(undefined);
    // Focus goes back to what opened the drawer.
    queueMicrotask(() => opener.current?.focus());
  }

  function focusCutoff() {
    setDrawer(undefined);
    queueMicrotask(() => {
      const card = document.getElementById("cutoff-card");
      card?.scrollIntoView({ block: "center", behavior: "smooth" });
      card?.focus();
    });
  }

  const empty = summary.events.length === 0 || summary.guests === 0;
  const busy = !!activeSend && !runner;
  // Why nothing can be sent right now, if so.
  const blocked = !emailReady ? SETUP_BODY : summary.rsvpOpen ? undefined : CUTOFF_PASSED;
  const filtered = filters.tab !== "all" || !!filters.q.trim();

  return (
    <main className="flex flex-1 flex-col gap-6 px-4 py-6 sm:gap-8 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-4xl leading-tight text-plum sm:text-5xl">
            Your <em className="text-champagne-deep">invitations</em>
          </h1>
          <p className="mt-1 text-sm text-ink-body">
            Send invitations by email and keep track of replies.
          </p>
        </div>
        {!empty && (
          <Button onClick={() => openDrawer({ kind: "invite" })} disabled={!emailReady}>
            <SendOutlineIcon className="text-base" />
            Send invitations
          </Button>
        )}
      </div>

      {empty ? (
        <InvitationsEmpty />
      ) : (
        <>
          {!emailReady && (
            <p
              role="alert"
              className="rounded-card border border-error-border bg-error-bg p-4 text-xs text-error"
            >
              {SETUP_BODY}
            </p>
          )}

          {busy && activeSend && (
            <div className="space-y-2 rounded-card border border-border bg-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="size-2 shrink-0 animate-pulse rounded-full bg-champagne" />
                  <p className="text-xs font-medium text-ink">{progressBanner(activeSend)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCancelling(activeSend)}
                    className="min-h-11 px-2 text-xs font-medium text-ink-secondary hover:text-plum"
                  >
                    Cancel send
                  </button>
                  <Button
                    size="md"
                    onClick={() => setRunner({ send: activeSend })}
                    disabled={!!blocked}
                  >
                    Resume
                  </Button>
                </div>
              </div>
              {emailReady && !summary.rsvpOpen && (
                <p role="alert" className="text-xs text-error">
                  {CUTOFF_LEAD}{" "}
                  <button
                    type="button"
                    onClick={focusCutoff}
                    className="font-medium underline underline-offset-2"
                  >
                    {CUTOFF_LINK}
                  </button>
                  {CUTOFF_TAIL}
                </p>
              )}
            </div>
          )}

          {!activeSend && !runner && lastFailed && (
            <LastFailures
              key={`${lastFailed.id}:${lastFailed.completedAt}`}
              send={lastFailed}
              blocked={blocked}
              onRetried={(send) => {
                setLastFailed(null);
                setActiveSend(send);
                setRunner({ send });
              }}
            />
          )}

          <Stats summary={summary} />

          <CutoffCard
            cutoff={summary.rsvpCutoffDate}
            weddingDate={summary.weddingDate}
            today={today}
            onSaved={() => void refresh()}
          />

          <EventReplies events={summary.events} />

          <GuestStatus
            tab={filters.tab}
            query={query}
            items={list.items}
            total={list.total}
            page={page}
            pageSize={STATUS_PAGE_SIZE}
            hasPrev={page > 1}
            hasNext={!!list.nextCursor}
            loading={loading}
            error={listError}
            unfiltered={!filtered}
            onTab={changeTab}
            onQuery={changeQuery}
            onRetry={() => void loadPage(filters, [undefined], 0)}
            onPrev={() => void loadPage(filters, cursors, page - 2)}
            onNext={() => void loadPage(filters, cursors, page)}
            onCopy={(g) => void copyLink(g)}
            onSendAgain={(g) => openDrawer({ kind: "invite", guest: { id: g.id, name: g.name } })}
            onRegenerate={(g) => setRegenerating({ id: g.id, name: g.name })}
          />
        </>
      )}

      <p role="status" className="sr-only">
        {notice}
      </p>
      {notice && (
        <div
          aria-hidden="true"
          className="fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 rounded-full bg-plum px-5 py-2.5 text-xs font-medium text-surface shadow-md"
        >
          {notice}
        </div>
      )}

      {drawer && !runner && (
        <SendDrawer
          summary={summary}
          quota={quota}
          initialKind={drawer.kind}
          guest={drawer.guest}
          onClose={closeDrawer}
          onChangeCutoff={focusCutoff}
          onStarted={(send: StartedSend) => {
            setDrawer(undefined);
            setActiveSend(send);
            setRunner({ send, skippedNoEmail: send.skippedNoEmail });
          }}
        />
      )}

      {runner && (
        <SendRunner
          send={runner.send}
          quota={quota}
          skippedNoEmail={runner.skippedNoEmail}
          onClose={() => {
            setRunner(undefined);
            void refresh();
          }}
        />
      )}

      {cancelling && (
        <CancelSendModal
          send={cancelling}
          onClose={() => setCancelling(undefined)}
          onDone={() => {
            setCancelling(undefined);
            say("Send cancelled");
            void refresh();
          }}
        />
      )}

      {regenerating && (
        <RegenerateModal
          guest={regenerating}
          onClose={() => setRegenerating(undefined)}
          onDone={() => {
            const name = regenerating.name;
            setRegenerating(undefined);
            say(`New link made for ${name}`);
            void refresh();
          }}
        />
      )}
    </main>
  );
}
