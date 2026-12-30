import type { PhotoFilter, PhotoItem, QrCodeItem, Storage } from "./types";

// Plain helpers for the Photos page. No server imports: the browser uses this file.

export const PAGE_SIZE = 24;
/** The most photos one bulk call may touch (the server's limit). */
export const BULK_LIMIT = 200;
export const WHOLE_WEDDING = "Whole wedding";

export const photoCountText = (n: number) => `${n} ${n === 1 ? "photo" : "photos"}`;

/** "840 MB" under a gigabyte, else "4.6 GB". Binary units, labelled the way people say them. */
export function formatBytes(bytes: number): string {
  const GB = 1024 ** 3;
  if (bytes >= GB) {
    const gb = bytes / GB;
    return `${Number.isInteger(gb) ? gb : gb.toFixed(1)} GB`;
  }
  return `${Math.round(bytes / 1024 ** 2)} MB`;
}

export type StorageNoticeInfo = { level: "nearly" | "full"; text: string };

/** The calm notice at 80% of the cap, and at 100%. Integer maths, so 79.99% never shows it. */
export function storageNotice({ usedBytes, capBytes }: Storage): StorageNoticeInfo | null {
  if (capBytes <= 0) return null;
  if (usedBytes >= capBytes) {
    return { level: "full", text: "Storage is full. New uploads are paused." };
  }
  if (usedBytes * 100 >= capBytes * 80) {
    return {
      level: "nearly",
      text: `Storage nearly full: ${formatBytes(usedBytes)} of ${formatBytes(capBytes)} used.`,
    };
  }
  return null;
}

/** The query string for one page of the list. */
export function listQuery(opts: { filter: PhotoFilter; showHidden: boolean; cursor?: string }) {
  const q = new URLSearchParams({ limit: String(PAGE_SIZE) });
  if (opts.filter !== "all") q.set("eventId", opts.filter);
  if (!opts.showHidden) q.set("hidden", "false");
  if (opts.cursor) q.set("cursor", opts.cursor);
  return `/api/photos?${q}`;
}

export type FilterChip = { key: PhotoFilter; label: string };

/**
 * All, each event in the order the API lists them, and "Whole wedding" only when some photos
 * have no event (the whole-wedding count is every photo, so the rest is what events don't hold).
 */
export function filterChips(codes: QrCodeItem[], storage: Storage): FilterChip[] {
  const events = codes.filter((c) => c.eventId);
  const inEvents = events.reduce((sum, c) => sum + c.photoCount, 0);
  return [
    { key: "all", label: "All" },
    ...events.map((c) => ({ key: c.eventId!, label: c.label })),
    ...(storage.photoCount - inEvents > 0 ? [{ key: "none", label: WHOLE_WEDDING }] : []),
  ];
}

export const uploaderLabel = (name: string | null) => name || "Guest";

const when = {
  short: new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }),
  full: new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }),
};

const upper = (s: string) => s.replace(/\b(am|pm)\b/, (m) => m.toUpperCase());

/** "13 Feb, 4:18 PM" in India time (the whole app uses IST). */
export const photoTime = (iso: string) => upper(when.short.format(new Date(iso)));
/** "13 Feb 2027, 4:18 PM". */
export const photoTimeLong = (iso: string) => upper(when.full.format(new Date(iso)));

/** True when every photo in the list is hidden (the bar then offers Show, not Hide). */
export const allHidden = (photos: PhotoItem[]) =>
  photos.length > 0 && photos.every((p) => p.hidden);
