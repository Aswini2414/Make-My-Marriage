"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { getJson } from "@/lib/api-client";
import {
  listPath,
  parseVendorFilters,
  type VendorFilterState,
  vendorFiltersToQuery,
} from "@/modules/vendors/format";
import type { VendorList } from "@/modules/vendors/types";

// The list engine of the Vendors page. It works like `useFilteredList` (filters kept in the
// address bar, a debounced search, answers that arrive late dropped, a refresh when the tab comes
// back), but the vendors API has no cursors: it sends every vendor for the filters, so changing
// the page only changes the address bar and the browser cuts the rows.

const SETTLE_MS = 300;

type Config = {
  /** The page the address bar asked for, loaded on the server. */
  initial: { list: VendorList; filters: VendorFilterState };
  /** Re-reads what sits beside the list (the summary cards, the dropdown values). */
  refreshAside: () => Promise<void>;
  /** False while a panel or dialog is open: coming back to the tab then leaves the page alone. */
  idle: boolean;
};

/** The part of the filters that changes the API request (everything but the page). */
const requestKey = (f: VendorFilterState) => listPath({ ...f, page: 1 });

export function useVendorList(config: Config) {
  const cfg = useRef(config);
  useEffect(() => {
    cfg.current = config;
  });

  const [list, setList] = useState(config.initial.list);
  // The filters `list` was loaded for. While a newer request runs the list is stale, and a page
  // must not be clamped against it (Back to page 3 would otherwise be rewritten to page 1).
  const [listKey, setListKey] = useState(() => requestKey(config.initial.filters));
  const [filters, setFilters] = useState(config.initial.filters);
  const [query, setQuery] = useState(config.initial.filters.q);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string>();
  const [notice, setNotice] = useState("");

  const filtersRef = useRef(filters);
  const latest = useRef(0);
  /** The last request that finished, so a page is only settled once no request is running. */
  const latestDone = useRef(0);
  const listKeyRef = useRef(listKey);
  useEffect(() => {
    listKeyRef.current = listKey;
  });
  const searchTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const writeUrl = useCallback((next: VendorFilterState, mode: "push" | "replace") => {
    const qs = vendorFiltersToQuery(next);
    const url = qs ? `?${qs}` : window.location.pathname;
    if (mode === "push") window.history.pushState(null, "", url);
    else window.history.replaceState(null, "", url);
  }, []);

  const load = useCallback(async (next: VendorFilterState) => {
    const id = ++latest.current;
    setLoading(true);
    setLoadError(undefined);
    const result = await getJson<VendorList>(listPath(next));
    if (id !== latest.current) return;
    latestDone.current = id;
    setLoading(false);
    if (result.ok) {
      setList(result.data);
      setListKey(requestKey(next));
    } else {
      setLoadError(
        result.error.code === "NETWORK"
          ? "We couldn't load your vendors. Check your connection and try again."
          : result.error.message,
      );
    }
  }, []);

  /** Moves to new filters or a new page: shown at once, written to the address bar, loaded. */
  const apply = useCallback(
    (next: VendorFilterState, mode: "push" | "replace" = "push") => {
      const reload = requestKey(next) !== requestKey(filtersRef.current);
      filtersRef.current = next;
      setFilters(next);
      setNotice("");
      writeUrl(next, mode);
      if (reload) void load(next);
    },
    [load, writeUrl],
  );

  /** After any change: the list and everything beside it. */
  const refresh = useCallback(async () => {
    await Promise.all([load(filtersRef.current), cfg.current.refreshAside()]);
  }, [load]);

  /** Follows an address-bar change this page did not make itself (Back, or a link here). */
  const syncFromUrl = useCallback(
    (search: string) => {
      const current = parseVendorFilters(new URLSearchParams(search));
      if (vendorFiltersToQuery(current) === vendorFiltersToQuery(filtersRef.current)) return;
      clearTimeout(searchTimer.current);
      searchTimer.current = undefined;
      const reload = requestKey(current) !== requestKey(filtersRef.current);
      filtersRef.current = current;
      setFilters(current);
      setQuery(current.q);
      if (reload) void load(current);
    },
    [load],
  );

  useEffect(() => {
    const onPop = () => syncFromUrl(window.location.search);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [syncFromUrl]);

  const search = useSearchParams().toString();
  const seenSearch = useRef(search);
  useEffect(() => {
    if (seenSearch.current === search) return;
    seenSearch.current = search;
    syncFromUrl(search);
  }, [search, syncFromUrl]);

  useEffect(() => () => clearTimeout(searchTimer.current), []);

  // Coming back to the tab picks up other members' changes, unless something is in progress.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && cfg.current.idle) void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  /** A page past the end (rows were deleted) shows the last one; the address bar says so too. */
  const settlePage = useCallback(
    (reached: number) => {
      if (reached === filtersRef.current.page) return;
      if (latestDone.current !== latest.current) return;
      if (listKeyRef.current !== requestKey(filtersRef.current)) return;
      const fixed = { ...filtersRef.current, page: reached };
      filtersRef.current = fixed;
      setFilters(fixed);
      writeUrl(fixed, "replace");
    },
    [writeUrl],
  );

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
    apply({ q: "", page: 1 });
  }

  return {
    list,
    listKey,
    filters,
    query,
    loading,
    loadError,
    notice,
    setNotice,
    load,
    apply,
    refresh,
    settlePage,
    changeQuery,
    dropQuery,
    clearFilters,
  };
}
