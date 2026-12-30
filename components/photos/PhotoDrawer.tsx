"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/Button";
import {
  ChevronLeftOutlineIcon,
  ChevronRightOutlineIcon,
  CloseOutlineIcon,
  ImageOutlineIcon,
} from "@/components/icons";
import { FormBanner } from "@/components/form/FormBanner";
import { useFocusTrap } from "@/components/ui/useFocusTrap";
import { photoTimeLong, uploaderLabel, WHOLE_WEDDING } from "@/modules/photos/format";
import type { PhotoItem } from "@/modules/photos/types";

/**
 * One photo, large, with its details and actions. A drawer on the right from tablet width up, a
 * sheet from the bottom on phones. Left and right arrows move through the loaded photos.
 */
export function PhotoDrawer({
  photos,
  index,
  busy,
  error,
  paused,
  onClose,
  onMove,
  onToggleHidden,
  onDelete,
  onDownload,
  onImageError,
}: {
  photos: PhotoItem[];
  index: number;
  busy: boolean;
  error?: string;
  /** A dialog is open on top (the delete question): the arrow keys wait. */
  paused: boolean;
  onClose: () => void;
  onMove: (to: number) => void;
  onToggleHidden: (photo: PhotoItem) => void;
  onDelete: (photo: PhotoItem) => void;
  onDownload: (photo: PhotoItem) => void;
  onImageError: () => void;
}) {
  const photo = photos[index]!;
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useFocusTrap(panel, onClose);

  const hasPrev = index > 0;
  const hasNext = index < photos.length - 1;
  useEffect(() => {
    if (paused) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select")) return;
      if (e.key === "ArrowLeft" && hasPrev) onMove(index - 1);
      if (e.key === "ArrowRight" && hasNext) onMove(index + 1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [paused, hasPrev, hasNext, index, onMove]);

  const row = "flex items-baseline justify-between gap-4 border-b border-border py-2.5";
  const arrow =
    "absolute top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-surface/90 text-plum transition-colors hover:bg-surface disabled:pointer-events-none disabled:opacity-40";
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end">
      <div className="absolute inset-0 bg-plum/30" onClick={onClose} aria-hidden="true" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative flex max-h-[92dvh] w-full flex-col rounded-t-card border border-border bg-surface pb-[env(safe-area-inset-bottom)] shadow-md sm:h-full sm:max-h-none sm:max-w-[460px] sm:rounded-none sm:border-y-0 sm:border-r-0 sm:pb-0"
      >
        <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-4 sm:px-6 sm:py-5">
          <div className="min-w-0">
            <h2 id={titleId} className="font-display text-2xl leading-tight text-plum">
              Photo details
            </h2>
            <p className="text-xs text-ink-secondary">
              {index + 1} of {photos.length}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-full text-ink-secondary transition-colors hover:text-plum"
          >
            <CloseOutlineIcon className="size-6" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          <div className="relative flex min-h-48 items-center justify-center overflow-hidden rounded-card border border-border bg-ivory">
            <DrawerImage
              key={photo.fullUrl ?? photo.thumbUrl ?? photo.id}
              src={photo.fullUrl ?? photo.thumbUrl}
              onError={onImageError}
            />
            <button
              type="button"
              aria-label="Previous photo"
              disabled={!hasPrev}
              onClick={() => onMove(index - 1)}
              className={`${arrow} left-2`}
            >
              <ChevronLeftOutlineIcon className="size-5" />
            </button>
            <button
              type="button"
              aria-label="Next photo"
              disabled={!hasNext}
              onClick={() => onMove(index + 1)}
              className={`${arrow} right-2`}
            >
              <ChevronRightOutlineIcon className="size-5" />
            </button>
          </div>
          <dl className="mt-5 text-sm">
            <div className={row}>
              <dt className="text-ink-secondary">Event</dt>
              <dd className="text-right font-medium text-ink">
                {photo.eventName ?? WHOLE_WEDDING}
              </dd>
            </div>
            <div className={row}>
              <dt className="text-ink-secondary">Uploaded by</dt>
              <dd className="min-w-0 text-right font-medium break-words text-ink">
                {uploaderLabel(photo.uploaderName)}
              </dd>
            </div>
            <div className={row}>
              <dt className="text-ink-secondary">Time</dt>
              <dd className="text-right font-medium text-ink">{photoTimeLong(photo.createdAt)}</dd>
            </div>
            {photo.hidden && (
              <div className={row}>
                <dt className="text-ink-secondary">Status</dt>
                <dd className="text-right font-medium text-ink">Hidden from guests</dd>
              </div>
            )}
          </dl>
          {error && <FormBanner className="mt-4">{error}</FormBanner>}
        </div>
        <div className="flex items-center gap-3 border-t border-border bg-ivory px-5 py-4 sm:px-6">
          <Button
            variant="secondary"
            className="flex-1"
            disabled={busy}
            onClick={() => onToggleHidden(photo)}
          >
            {photo.hidden ? "Show" : "Hide"}
          </Button>
          <Button
            variant="secondary"
            className="flex-1 border-error-border text-error hover:border-error"
            disabled={busy}
            onClick={() => onDelete(photo)}
          >
            Delete
          </Button>
          <Button className="flex-1" disabled={busy} onClick={() => onDownload(photo)}>
            Download
          </Button>
        </div>
      </div>
    </div>
  );
}

function DrawerImage({ src, onError }: { src: string | null; onError: () => void }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div className="flex h-48 items-center justify-center text-mauve">
        <ImageOutlineIcon className="size-10" />
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a short-lived signed storage link
    <img
      src={src}
      alt=""
      onError={() => {
        setFailed(true);
        onError();
      }}
      className="max-h-[50dvh] w-full object-contain sm:max-h-[56dvh]"
    />
  );
}
