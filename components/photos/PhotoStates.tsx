"use client";

import { Button } from "@/components/Button";
import { PhotoLibraryIcon } from "@/components/icons";

/** Grey bars where the QR rows will be, while the first load runs. */
export function QrSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading QR codes"
      className="animate-pulse divide-y divide-border"
    >
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex items-center gap-4 py-3.5">
          <div className="size-10 rounded-lg bg-lilac" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-32 rounded bg-lilac" />
            <div className="h-3 w-16 rounded bg-lilac/70" />
          </div>
          <div className="h-8 w-28 rounded-full bg-lilac/70" />
        </div>
      ))}
    </div>
  );
}

/** Grey squares where the photos will be. */
export function GridSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading photos"
      className="grid animate-pulse grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5"
    >
      {Array.from({ length: 10 }, (_, i) => (
        <div key={i} className="aspect-square rounded-lg bg-lilac" />
      ))}
    </div>
  );
}

/** Something could not be loaded; the page around it still works. */
export function LoadError({
  what,
  message,
  onRetry,
}: {
  what: string;
  message: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-3 rounded-card border border-error-border bg-error-bg px-6 py-10 text-center"
    >
      <h2 className="font-display text-2xl text-error">We couldn&apos;t load {what}</h2>
      <p className="max-w-sm text-sm text-ink-body">{message}</p>
      <Button variant="outline" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

/** The wedding has no photos at all yet. */
export function PhotosEmpty() {
  return (
    <section className="flex flex-col items-center justify-center rounded-card border border-border bg-surface px-8 py-16 text-center sm:py-20">
      <div className="mb-4 flex size-14 items-center justify-center rounded-full border border-border bg-lilac text-plum">
        <PhotoLibraryIcon className="size-7" />
      </div>
      <p className="max-w-md text-base text-ink">
        No photos yet. Share a QR code at your events so guests can start uploading.
      </p>
    </section>
  );
}

/** Photos exist, but none match the chip or the hidden switch. */
export function NoPhotosHere({ onShowAll }: { onShowAll: () => void }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
      <h2 className="font-display text-2xl text-plum">No photos to show here</h2>
      <p className="text-sm text-ink-body">Try another event, or turn on Show hidden.</p>
      <Button variant="outline" className="mt-2" onClick={onShowAll}>
        Show all photos
      </Button>
    </div>
  );
}
