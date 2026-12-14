"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getJson } from "@/lib/api-client";
import { type DirectoryFilters, directoryPath } from "@/modules/vendors/format";
import type { SharedVendorItem, SharedVendorList } from "@/modules/vendors/types";

/** Typing in a text filter waits this long before asking. */
const DEBOUNCE_MS = 300;

type State = {
  items: SharedVendorItem[];
  nextCursor?: string;
  status: "loading" | "ready" | "error";
  error?: string;
  loadingMore: boolean;
  moreError?: string;
};

/**
 * The directory under the given filters, 12 at a time. A change of filters starts again from the
 * top; an answer that arrives after a newer request is dropped.
 */
export function useSharedVendors(filters: DirectoryFilters) {
  const [state, setState] = useState<State>({ items: [], status: "loading", loadingMore: false });
  const request = useRef(0);
  /** True once the first load has been sent; later filter changes wait for typing to stop. */
  const started = useRef(false);
  /** The filters the shown list (and its cursor) belong to. */
  const shown = useRef<DirectoryFilters>(undefined);
  const { category, city, q } = filters;

  const load = useCallback(async (f: DirectoryFilters) => {
    const id = ++request.current;
    shown.current = f;
    setState((s) => ({ ...s, status: "loading", error: undefined, moreError: undefined }));
    const result = await getJson<SharedVendorList>(directoryPath(f));
    if (id !== request.current) return;
    setState(
      result.ok
        ? {
            items: result.data.items,
            nextCursor: result.data.nextCursor,
            status: "ready",
            loadingMore: false,
          }
        : { items: [], status: "error", error: result.error.message, loadingMore: false },
    );
  }, []);

  useEffect(() => {
    const f = { category, city, q };
    // The first load goes at once; later changes wait for typing to stop. Marked inside the
    // timer, so a cancelled first run (React strict mode in dev) does not delay the real one.
    const timer = setTimeout(
      () => {
        started.current = true;
        void load(f);
      },
      started.current ? DEBOUNCE_MS : 0,
    );
    return () => clearTimeout(timer);
  }, [category, city, q, load]);

  const loadMore = useCallback(async () => {
    const cursor = state.nextCursor;
    const f = shown.current;
    if (!cursor || !f || state.loadingMore) return;
    // The cursor only fits the filters it came with. While newer filters wait for their reload,
    // Load more does nothing rather than ask for the wrong page.
    if (f.category !== category || f.city !== city || f.q !== q) return;
    const id = request.current;
    setState((s) => ({ ...s, loadingMore: true, moreError: undefined }));
    const result = await getJson<SharedVendorList>(directoryPath(f, cursor));
    if (id !== request.current) return;
    setState((s) =>
      result.ok
        ? {
            ...s,
            // An entry can move between pages while someone reads; never show it twice.
            items: [
              ...s.items,
              ...result.data.items.filter((n) => !s.items.some((o) => o.id === n.id)),
            ],
            nextCursor: result.data.nextCursor,
            loadingMore: false,
          }
        : { ...s, loadingMore: false, moreError: result.error.message },
    );
  }, [state.nextCursor, state.loadingMore, category, city, q]);

  return { ...state, loadMore, retry: () => void load({ category, city, q }) };
}
