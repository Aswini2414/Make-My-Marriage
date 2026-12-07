"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { PlusBoldIcon } from "@/components/icons";
import { getJson } from "@/lib/api-client";
import { formatPaise } from "@/lib/money";
import { type FetchPage, showingText, walkToPage } from "@/modules/guests/format";
import {
  clearFilter,
  dropUnknownEvent,
  type ExpenseFilterState,
  expenseFiltersToQuery,
  exportPath,
  hasActiveFilters,
  listQuery,
  NO_FILTERS,
  PAGE_SIZE,
  parseExpenseFilters,
  totalLabel,
} from "@/modules/money/format";
import type { ExpenseItem, ExpenseList, ExpenseSummary } from "@/modules/money/types";
import { DeleteExpenseModal } from "./DeleteExpenseModal";
import { ExpenseDrawer } from "./ExpenseDrawer";
import { ExpenseFilters } from "./ExpenseFilters";
import { ExpenseCards, ExpenseTable } from "./ExpenseRows";
import {
  ExpensesEmpty,
  ExpensesError,
  ExpensesSkeleton,
  NoMatchingExpenses,
} from "./ExpenseStates";
import { ExportButton } from "./ExportButton";
import { MoneyHeader } from "./MoneyHeader";
import { SummaryCards } from "./SummaryCards";
import { WhereMoneyWent } from "./WhereMoneyWent";

type Props = {
  /** The page the address bar asked for, loaded on the server. */
  initial: { list: ExpenseList; filters: ExpenseFilterState; cursors: (string | undefined)[] };
  summary: ExpenseSummary;
  events: { id: string; name: string }[];
  payers: string[];
  /** Today in India time, so the server and the browser agree on the default date. */
  today: string;
};

type Panel = { kind: "add" } | { kind: "edit"; expense: ExpenseItem };

/** The part of the filters that decides which cursors are valid (everything except the page). */
const cursorKey = (f: ExpenseFilterState) => expenseFiltersToQuery({ ...f, page: 1 });

const LOAD_FAILED = "We couldn't load your expenses. Check your connection and try again.";

/** The Money page, Expenses tab: numbers, filters in the address bar, the log and its panels. */
export function ExpensesView({
  initial,
  summary: initialSummary,
  events,
  payers: initialPayers,
  today,
}: Props) {
  const [list, setList] = useState(initial.list);
  // The page `list` holds. `filters.page` moves first, so "Showing 26-50" would otherwise be
  // paired with the old rows while the next page loads.
  const [listPage, setListPage] = useState(initial.filters.page);
  const [filters, setFilters] = useState(initial.filters);
  const [query, setQuery] = useState(initial.filters.q);
  // The summary and the panel always cover the whole wedding: the summary API takes no filters.
  const [summary, setSummary] = useState(initialSummary);
  const [payers, setPayers] = useState(initialPayers);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string>();
  const [notice, setNotice] = useState("");
  const [panel, setPanel] = useState<Panel>();
  const [deleting, setDeleting] = useState<ExpenseItem>();

  // The cursors of the pages already seen for the current filters, so Next and Previous are one
  // request. `cursors[n]` fetches page n + 1.
  const cursors = useRef({ key: cursorKey(initial.filters), list: initial.cursors });
  const latest = useRef(0);
  const filtersRef = useRef(filters);
  const searchTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const returnTo = useRef("add");

  const writeUrl = useCallback((next: ExpenseFilterState, mode: "push" | "replace") => {
    const qs = expenseFiltersToQuery(next);
    const url = qs ? `?${qs}` : window.location.pathname;
    if (mode === "push") window.history.pushState(null, "", url);
    else window.history.replaceState(null, "", url);
  }, []);

  /**
   * Loads the page `next` asks for. A page whose cursor is known is one request; any other is
   * reached by following the cursors from the first page. Answers that arrive after a newer
   * request was made are dropped.
   */
  const load = useCallback(
    async (next: ExpenseFilterState, { fresh = false }: { fresh?: boolean } = {}) => {
      const id = ++latest.current;
      setLoading(true);
      setLoadError(undefined);
      let message: string | undefined;
      const fetchPage: FetchPage<ExpenseList> = async (cursor) => {
        const result = await getJson<ExpenseList>(`/api/expenses?${listQuery(next, cursor)}`);
        if (result.ok) return result.data;
        message = result.error.code === "NETWORK" ? LOAD_FAILED : result.error.message;
        return undefined;
      };
      const key = cursorKey(next);
      const known = cursors.current.key === key && !fresh ? cursors.current.list : [undefined];
      let reached: { list: ExpenseList; cursors: (string | undefined)[]; page: number } | undefined;
      if (next.page === 1 || known[next.page - 1] !== undefined) {
        const cursor = next.page === 1 ? undefined : known[next.page - 1];
        const page = await fetchPage(cursor);
        // An empty page past the first means the log got shorter: walk back to the last page.
        if (page && page.items.length === 0 && next.page > 1) {
          reached = await walkToPage(fetchPage, next.page);
        } else if (page) {
          reached = { list: page, cursors: known, page: next.page };
        }
      } else {
        reached = await walkToPage(fetchPage, next.page);
      }
      if (id !== latest.current) return;
      setLoading(false);
      if (!reached) {
        setLoadError(message ?? "Something went wrong. Please try again.");
        return;
      }
      const merged = [...known];
      reached.cursors.forEach((c, i) => {
        if (c !== undefined) merged[i] = c;
      });
      if (reached.list.nextCursor) merged[reached.page] = reached.list.nextCursor;
      cursors.current = { key, list: merged };
      setList(reached.list);
      setListPage(reached.page);
      if (reached.page !== next.page) {
        // The page asked for is past the end (expenses were deleted): show the last one.
        const fixed = { ...next, page: reached.page };
        filtersRef.current = fixed;
        setFilters(fixed);
        writeUrl(fixed, "replace");
      }
    },
    [writeUrl],
  );

  /** Moves to new filters or a new page: shown at once, written to the address bar, loaded. */
  const apply = useCallback(
    (next: ExpenseFilterState, mode: "push" | "replace" = "push") => {
      filtersRef.current = next;
      setFilters(next);
      setNotice("");
      writeUrl(next, mode);
      void load(next);
    },
    [load, writeUrl],
  );

  const refreshNumbers = useCallback(async () => {
    const [s, p] = await Promise.all([
      getJson<ExpenseSummary>("/api/expenses/summary"),
      getJson<{ items: string[] }>("/api/expenses/payers"),
    ]);
    if (s.ok) setSummary(s.data);
    if (p.ok) setPayers(p.data.items);
  }, []);

  /** After any change: the list (from the first page, so cursors are not stale) and the numbers. */
  const refresh = useCallback(async () => {
    await Promise.all([load(filtersRef.current, { fresh: true }), refreshNumbers()]);
  }, [load, refreshNumbers]);

  /** Follows an address-bar change this page did not make itself (Back, or a link to /money). */
  const syncFromUrl = useCallback(
    (search: string) => {
      const current = dropUnknownEvent(parseExpenseFilters(new URLSearchParams(search)), events);
      if (expenseFiltersToQuery(current) === expenseFiltersToQuery(filtersRef.current)) return;
      // A search typed just before Back must not be applied on top of the page Back restored.
      clearTimeout(searchTimer.current);
      searchTimer.current = undefined;
      filtersRef.current = current;
      setFilters(current);
      setQuery(current.q);
      void load(current);
    },
    [events, load],
  );

  useEffect(() => {
    const onPop = () => syncFromUrl(window.location.search);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [syncFromUrl]);

  // So does a client-side link to /money from elsewhere while this page is open with filters.
  const search = useSearchParams().toString();
  const seenSearch = useRef(search);
  useEffect(() => {
    if (seenSearch.current === search) return;
    seenSearch.current = search;
    syncFromUrl(search);
  }, [search, syncFromUrl]);

  useEffect(() => () => clearTimeout(searchTimer.current), []);

  // A link to a page past the end shows the last page: the address bar should say so too.
  useEffect(() => {
    const wanted = expenseFiltersToQuery(initial.filters);
    if (window.location.search.replace(/^\?/, "") !== wanted) writeUrl(initial.filters, "replace");
    // Once, for the page as the server rendered it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Coming back to the tab picks up other members' changes, unless something is in progress.
  const idle = useRef(true);
  useEffect(() => {
    idle.current = !panel && !deleting;
  }, [panel, deleting]);
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && idle.current) void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  function changeQuery(text: string) {
    setQuery(text);
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      searchTimer.current = undefined;
      const trimmed = text.trim();
      if (trimmed === filtersRef.current.q) return;
      apply({ ...filtersRef.current, q: trimmed, page: 1 }, "replace");
    }, 300);
  }

  function clearFilters() {
    clearTimeout(searchTimer.current);
    searchTimer.current = undefined;
    setQuery("");
    apply(NO_FILTERS);
  }

  // When a panel closes, focus goes back to the control that opened it.
  const dialogOpen = !!panel || !!deleting;
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !dialogOpen && document.activeElement === document.body) {
      const visible = (key: string) =>
        [...document.querySelectorAll<HTMLElement>(`[data-focus-return="${key}"]`)].find(
          (el) => el.offsetParent !== null,
        );
      (visible(returnTo.current) ?? visible("add"))?.focus();
    }
    wasOpen.current = dialogOpen;
  }, [dialogOpen]);

  const openPanel = (next: Panel, from: string) => {
    returnTo.current = from;
    setPanel(next);
  };

  const items = list.items;
  const filtered = hasActiveFilters(filters);
  const nothingAtAll = summary.count === 0 && list.count === 0 && !filtered;
  const rowProps = {
    items,
    onEdit: (expense: ExpenseItem) => openPanel({ kind: "edit", expense }, expense.id),
    onDelete: (expense: ExpenseItem) => {
      returnTo.current = expense.id;
      setDeleting(expense);
    },
  };
  const lastPage = !list.nextCursor;
  const showing = showingText(listPage, PAGE_SIZE, items.length, list.count);

  return (
    <main className="flex flex-1 flex-col gap-6 px-4 py-6 sm:gap-8 sm:p-8">
      <MoneyHeader active="expenses">
        <ExportButton path={exportPath(filters)} />
        <Button data-focus-return="add" onClick={() => openPanel({ kind: "add" }, "add")}>
          <PlusBoldIcon className="size-3.5" />
          Add expense
        </Button>
      </MoneyHeader>

      <SummaryCards summary={summary} />
      <WhereMoneyWent summary={summary} filtered={filtered} />

      {nothingAtAll ? (
        <ExpensesEmpty onAdd={() => openPanel({ kind: "add" }, "add")} />
      ) : (
        <div className="flex flex-col gap-4 sm:gap-5">
          <ExpenseFilters
            query={query}
            filters={filters}
            events={events}
            payers={payers}
            today={today}
            onQuery={changeQuery}
            onChange={(patch) => apply({ ...filters, ...patch, page: 1 })}
            onRemove={(key) => {
              if (key === "q") {
                clearTimeout(searchTimer.current);
                setQuery("");
              }
              apply(clearFilter(filters, key));
            }}
            onClear={clearFilters}
          />

          {notice && (
            <p role="status" className="text-xs text-ink-secondary">
              {notice}
            </p>
          )}

          <div
            aria-busy={loading}
            className={`overflow-hidden rounded-card border border-border bg-surface shadow-card transition-opacity ${
              loading && items.length > 0 ? "opacity-60" : ""
            }`}
          >
            {loadError ? (
              <ExpensesError
                message={loadError}
                onRetry={() => void load(filters, { fresh: true })}
              />
            ) : loading && items.length === 0 ? (
              <ExpensesSkeleton />
            ) : items.length === 0 ? (
              filtered ? (
                <NoMatchingExpenses />
              ) : (
                <p className="px-6 py-14 text-center text-sm text-ink-secondary">
                  No expenses on this page.
                </p>
              )
            ) : (
              <>
                <ExpenseTable {...rowProps} />
                <ExpenseCards {...rowProps} />
              </>
            )}
          </div>

          {items.length > 0 && !loadError && (
            <div className="flex flex-wrap items-center justify-between gap-3 text-[13px] text-ink-secondary">
              <p role="status" aria-live="polite">
                {showing}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  disabled={loading || filters.page <= 1}
                  onClick={() => apply({ ...filters, page: filters.page - 1 })}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  disabled={loading || lastPage}
                  onClick={() => apply({ ...filters, page: filters.page + 1 })}
                >
                  Next
                </Button>
              </div>
              <p className="w-full text-right font-medium text-ink tabular-nums sm:w-auto">
                {totalLabel(filtered)}: {formatPaise(list.totalPaise)}
              </p>
            </div>
          )}
        </div>
      )}

      {panel && (
        <ExpenseDrawer
          expense={panel.kind === "edit" ? panel.expense : undefined}
          events={events}
          payers={payers}
          today={today}
          onClose={() => setPanel(undefined)}
          onSaved={() => {
            setNotice(panel.kind === "edit" ? "Expense updated." : "Expense added.");
            setPanel(undefined);
            void refresh();
          }}
          onDelete={
            panel.kind === "edit"
              ? () => {
                  const expense = panel.expense;
                  setPanel(undefined);
                  returnTo.current = expense.id;
                  setDeleting(expense);
                }
              : undefined
          }
        />
      )}
      {deleting && (
        <DeleteExpenseModal
          expense={deleting}
          onClose={() => setDeleting(undefined)}
          onDeleted={() => {
            setNotice("Expense deleted.");
            setDeleting(undefined);
            void refresh();
          }}
        />
      )}
    </main>
  );
}
