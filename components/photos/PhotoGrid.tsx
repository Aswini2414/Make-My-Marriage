"use client";

import { useState } from "react";
import { CheckIcon, ImageOutlineIcon } from "@/components/icons";
import { photoTime, uploaderLabel } from "@/modules/photos/format";
import type { PhotoItem } from "@/modules/photos/types";

/** The thumbnail, or a calm placeholder if it still fails after the links were refreshed. */
function TileImage({ src, onError }: { src: string | null; onError: () => void }) {
  // The parent gives this a new key when the link changes, so a refreshed link gets a fresh try.
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div className="flex size-full items-center justify-center bg-lilac text-mauve">
        <ImageOutlineIcon className="size-8" />
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a short-lived signed storage link
    <img
      src={src}
      alt=""
      loading="lazy"
      draggable={false}
      onError={() => {
        setFailed(true);
        onError();
      }}
      className="size-full object-cover"
    />
  );
}

/** Square thumbnails, 5 to a row on desktop, 3 on tablets, 2 on phones. */
export function PhotoGrid({
  photos,
  selecting,
  selected,
  onOpen,
  onToggle,
  onImageError,
}: {
  photos: PhotoItem[];
  selecting: boolean;
  selected: ReadonlySet<string>;
  onOpen: (id: string) => void;
  onToggle: (id: string) => void;
  onImageError: () => void;
}) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
      {photos.map((p) => {
        const on = selected.has(p.id);
        const who = uploaderLabel(p.uploaderName);
        return (
          <li
            key={p.id}
            className={`group relative aspect-square overflow-hidden rounded-lg border ${
              on ? "border-2 border-plum" : "border-border"
            }`}
          >
            <button
              type="button"
              data-focus-return={`photo-${p.id}`}
              aria-label={`${selecting ? "Select" : "Open"} photo by ${who}${p.hidden ? " (hidden)" : ""}`}
              aria-pressed={selecting ? on : undefined}
              onClick={() => (selecting ? onToggle(p.id) : onOpen(p.id))}
              className={`block size-full bg-lilac focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-plum ${
                p.hidden ? "opacity-75" : ""
              }`}
            >
              <TileImage key={p.thumbUrl ?? "none"} src={p.thumbUrl} onError={onImageError} />
            </button>
            {/* Who and when, on hover or keyboard focus (desktop). Plain text, never markup. */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 hidden flex-col bg-gradient-to-t from-ink/70 to-transparent p-3 pt-8 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 lg:flex"
            >
              <span className="truncate text-[13px] font-medium text-surface">{who}</span>
              <span className="text-xs text-surface/80">{photoTime(p.createdAt)}</span>
            </div>
            {p.hidden && (
              <span className="pointer-events-none absolute top-2.5 right-2.5 rounded-full border border-border bg-lilac px-2.5 py-0.5 text-[11px] font-medium tracking-wider text-plum uppercase">
                Hidden
              </span>
            )}
            {selecting && (
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute top-2.5 left-2.5 flex size-5 items-center justify-center rounded border ${
                  on ? "border-plum bg-plum text-ivory" : "border-surface bg-ink/30"
                }`}
              >
                {on && <CheckIcon className="size-3.5" />}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
