"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getJson } from "@/lib/api-client";
import { listQuery } from "@/modules/photos/format";
import type { PhotoFilter, PhotoItem, PhotoPage } from "@/modules/photos/types";

/** Signed links last 10 minutes; ask again before that when the tab comes back. */
export const STALE_AFTER_MS = 8 * 60 * 1000;
/** One refresh of the links per this long, so a broken image can never cause a loop. */
const REFRESH_GUARD_MS = 30 * 1000;

type Loaded = {
  key: string;
  items: PhotoItem[];
  next: string | null;
  error?: string;
};

/**
 * The photos for a filter: the first page, "Load more", and fresh links for what is on screen.
 * Each loaded page remembers the cursor it was fetched with, so the links can be asked for again
 * page by page and merged by id.
 */
export function usePhotoList(filter: PhotoFilter, showHidden: boolean) {
  const [tries, setTries] = useState(0);
  const key = `${filter}|${showHidden}|${tries}`;
  const [loaded, setLoaded] = useState<Loaded>();
  const [more, setMore] = useState<{ busy: boolean; error?: string }>({ busy: false });
  const cursors = useRef<(string | undefined)[]>([undefined]);
  const keyRef = useRef(key);
  useEffect(() => {
    keyRef.current = key;
  });
  const loadedAt = useRef(0);
  const refreshedAt = useRef(0);

  useEffect(() => {
    let live = true;
    getJson<PhotoPage>(listQuery({ filter, showHidden })).then((res) => {
      if (!live) return;
      cursors.current = [undefined];
      loadedAt.current = Date.now();
      refreshedAt.current = 0;
      setMore({ busy: false });
      setLoaded(
        res.ok
          ? { key, items: res.data.items, next: res.data.nextCursor }
          : { key, items: [], next: null, error: res.error.message },
      );
    });
    return () => {
      live = false;
    };
  }, [filter, showHidden, key]);

  const current = loaded?.key === key ? loaded : undefined;
  const status = !current ? "loading" : current.error ? "error" : "ready";

  const loadMore = useCallback(async () => {
    if (!current?.next || more.busy) return;
    const cursor = current.next;
    setMore({ busy: true });
    const res = await getJson<PhotoPage>(listQuery({ filter, showHidden, cursor }));
    // The filter changed while this was loading: its answer belongs to a list that is gone.
    if (keyRef.current !== key) return;
    if (!res.ok) return setMore({ busy: false, error: res.error.message });
    cursors.current.push(cursor);
    setMore({ busy: false });
    setLoaded((l) => {
      if (!l || l.key !== key) return l;
      const have = new Set(l.items.map((p) => p.id));
      return {
        ...l,
        items: [...l.items, ...res.data.items.filter((p) => !have.has(p.id))],
        next: res.data.nextCursor,
      };
    });
  }, [current, more.busy, filter, showHidden, key]);

  /**
   * Asks for the loaded pages again and swaps in the new links. At most once every 30 seconds,
   * so a photo that will not load cannot make this run in a circle.
   */
  const refreshLinks = useCallback(
    async (force = false) => {
      const now = Date.now();
      if (!force && now - refreshedAt.current < REFRESH_GUARD_MS) return;
      if (force && now - refreshedAt.current < 2000) return;
      refreshedAt.current = now;
      const fresh = new Map<string, PhotoItem>();
      for (const cursor of [...cursors.current]) {
        const res = await getJson<PhotoPage>(listQuery({ filter, showHidden, cursor }));
        if (!res.ok) return;
        for (const p of res.data.items) fresh.set(p.id, p);
      }
      loadedAt.current = Date.now();
      setLoaded((l) =>
        l && l.key === key
          ? {
              ...l,
              items: l.items.map((p) => {
                const f = fresh.get(p.id);
                return f ? { ...p, thumbUrl: f.thumbUrl, fullUrl: f.fullUrl } : p;
              }),
            }
          : l,
      );
    },
    [filter, showHidden, key],
  );

  /** Asks for fresh links if the page has been open a while (the tab just came back). */
  const refreshIfStale = useCallback(() => {
    if (Date.now() - loadedAt.current > STALE_AFTER_MS) void refreshLinks(true);
  }, [refreshLinks]);

  const change = useCallback(
    (fn: (items: PhotoItem[]) => PhotoItem[]) =>
      setLoaded((l) => (l && l.key === key ? { ...l, items: fn(l.items) } : l)),
    [key],
  );

  return {
    status,
    error: current?.error ?? "",
    items: current?.items ?? [],
    hasMore: !!current?.next,
    moreBusy: more.busy,
    moreError: more.error,
    loadMore,
    refreshLinks,
    refreshIfStale,
    /** Loads the first page again (Try again, or after a change made elsewhere). */
    reload: () => setTries((t) => t + 1),
    update: (ids: ReadonlySet<string>, patch: Partial<PhotoItem>) =>
      change((items) => items.map((p) => (ids.has(p.id) ? { ...p, ...patch } : p))),
    remove: (ids: ReadonlySet<string>) => change((items) => items.filter((p) => !ids.has(p.id))),
  };
}
