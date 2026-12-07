"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { getJson } from "@/lib/api-client";
import { type FetchPage, walkToPage } from "@/modules/guests/format";

// The list engine shared by the Expenses and Gifts tabs: filters kept in the address bar, a
// debounced search, keyset pages with a cursor cache, and answers that arrive late dropped.

type Filters = { q: string; page: number };
type Page = { items: unknown[]; nextCursor?: string };

export type FilteredListConfig<F extends Filters, L extends Page> = {
  /** The page the address bar asked for, loaded on the server. */
  initial: { list: L; filters: F; cursors: (string | undefined)[] };
  /** "/api/expenses": the list is read from `${endpoint}?${listQuery(...)}`. */
  endpoint: string;
  /** The address-bar form of the filters. */
  toQuery: (filters: F) => string;
  /** The API query for one page. */
  listQuery: (filters: F, cursor?: string) => string;
  /** The filters in an address-bar search string (unknown ids already dropped). */
  fromSearch: (search: string) => F;
  /** No filters at all, on page 1. */
  none: F;
  /** Re-reads what sits beside the list (the summary cards, suggestions). */
  refreshAside: () => Promise<void>;
  /** False while a panel or dialog is open: coming back to the tab then leaves the page alone. */
  idle: boolean;
  /** What a failed load says about the list: "expenses". */
  what: string;
};

const SETTLE_MS = 300;

/** State and actions for a filtered, paged list. */
export function useFilteredList<F extends Filters, L extends Page>(
  config: FilteredListConfig<F, L>,
) {
  const { initial } = config;
  // The latest options, read by handlers, so they need not be dependencies.
  const cfg = useRef(config);
  useEffect(() => {
    cfg.current = config;
  });

  const [list, setList] = useState(initial.list);
  // The page `list` holds. `filters.page` moves first, so "Showing 26-50" would otherwise be
  // paired with the old rows while the next page loads.
  const [listPage, setListPage] = useState(initial.filters.page);
  const [filters, setFilters] = useState(initial.filters);
  const [query, setQuery] = useState(initial.filters.q);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string>();
  const [notice, setNotice] = useState("");

  // The cursors of the pages already seen for the current filters, so Next and Previous are one
  // request. `cursors[n]` fetches page n + 1.
  const keyOf = (f: F) => cfg.current.toQuery({ ...f, page: 1 });
  const cursors = useRef({
    key: config.toQuery({ ...initial.filters, page: 1 }),
    list: initial.cursors,
  });
  const latest = useRef(0);
  const filtersRef = useRef(filters);
  const searchTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const writeUrl = useCallback((next: F, mode: "push" | "replace") => {
    const qs = cfg.current.toQuery(next);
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
    async (next: F, { fresh = false }: { fresh?: boolean } = {}) => {
      const id = ++latest.current;
      setLoading(true);
      setLoadError(undefined);
      let message: string | undefined;
      const fetchPage: FetchPage<L> = async (cursor) => {
        const result = await getJson<L>(
          `${cfg.current.endpoint}?${cfg.current.listQuery(next, cursor)}`,
        );
        if (result.ok) return result.data;
        message =
          result.error.code === "NETWORK"
            ? `We couldn't load your ${cfg.current.what}. Check your connection and try again.`
            : result.error.message;
        return undefined;
      };
      const key = keyOf(next);
      const known = cursors.current.key === key && !fresh ? cursors.current.list : [undefined];
      let reached: { list: L; cursors: (string | undefined)[]; page: number } | undefined;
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
        // The page asked for is past the end (rows were deleted): show the last one.
        const fixed = { ...next, page: reached.page };
        filtersRef.current = fixed;
        setFilters(fixed);
        writeUrl(fixed, "replace");
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [writeUrl],
  );

  /** Moves to new filters or a new page: shown at once, written to the address bar, loaded. */
  const apply = useCallback(
    (next: F, mode: "push" | "replace" = "push") => {
      filtersRef.current = next;
      setFilters(next);
      setNotice("");
      writeUrl(next, mode);
      void load(next);
    },
    [load, writeUrl],
  );

  /** After any change: the list (from the first page, so cursors are not stale) and the rest. */
  const refresh = useCallback(async () => {
    await Promise.all([load(filtersRef.current, { fresh: true }), cfg.current.refreshAside()]);
  }, [load]);

  /** Follows an address-bar change this page did not make itself (Back, or a link here). */
  const syncFromUrl = useCallback(
    (search: string) => {
      const current = cfg.current.fromSearch(search);
      // This page's own address-bar writes land here too: nothing to follow.
      if (cfg.current.toQuery(current) === cfg.current.toQuery(filtersRef.current)) return;
      // Back or Forward wins over a search typed a moment ago.
      clearTimeout(searchTimer.current);
      searchTimer.current = undefined;
      filtersRef.current = current;
      setFilters(current);
      setQuery(current.q);
      void load(current);
    },
    [load],
  );

  useEffect(() => {
    const onPop = () => syncFromUrl(window.location.search);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [syncFromUrl]);

  // So does a client-side link to this page from elsewhere while it is open with filters.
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
    const wanted = cfg.current.toQuery(initial.filters);
    if (window.location.search.replace(/^\?/, "") !== wanted) writeUrl(initial.filters, "replace");
    // Once, for the page as the server rendered it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Coming back to the tab picks up other members' changes, unless something is in progress.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && cfg.current.idle) void refresh();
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
    }, SETTLE_MS);
  }

  /** The search box was emptied from outside (its chip, or Clear filters). */
  function dropQuery() {
    clearTimeout(searchTimer.current);
    searchTimer.current = undefined;
    setQuery("");
  }

  function clearFilters() {
    dropQuery();
    apply(cfg.current.none);
  }

  return {
    list,
    listPage,
    filters,
    filtersRef,
    query,
    loading,
    loadError,
    notice,
    setNotice,
    load,
    apply,
    refresh,
    changeQuery,
    dropQuery,
    clearFilters,
  };
}

/**
 * When a panel or dialog closes, focus goes back to the control that opened it: the element
 * marked `data-focus-return` with the key given to `from`, or the Add button.
 */
export function useFocusReturn(dialogOpen: boolean) {
  const returnTo = useRef("add");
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
  return returnTo;
}
