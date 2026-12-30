"use client";

/** The bar for selected photos: Hide or Show, and Delete. Fixed at the bottom of the screen. */
export function SelectionBar({
  count,
  action,
  busy,
  note,
  onAction,
  onDelete,
  onClear,
}: {
  count: number;
  /** "Show" when every selected photo is hidden, else "Hide". */
  action: "Hide" | "Show";
  busy: boolean;
  /** A muted line above the bar: the 200 limit, or what went wrong. */
  note?: string;
  onAction: () => void;
  onDelete: () => void;
  onClear: () => void;
}) {
  const btn =
    "flex h-11 items-center rounded-full px-3 text-[13px] font-medium whitespace-nowrap transition-colors hover:bg-surface/10 disabled:pointer-events-none disabled:opacity-50 sm:h-9";
  return (
    <div className="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 flex flex-col items-center gap-2 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 lg:left-[calc(50%+7.5rem)]">
      {note && (
        <p
          role="status"
          className="rounded-full border border-warning-border bg-warning-bg px-4 py-1.5 text-center text-xs text-warning"
        >
          {note}
        </p>
      )}
      <div
        role="toolbar"
        aria-label="Selected photos"
        className="flex w-full items-center justify-between gap-3 rounded-full bg-plum px-5 py-2 text-ivory shadow-md sm:w-auto sm:gap-6"
      >
        <span className="text-[13px] font-medium whitespace-nowrap">{count} selected</span>
        <div className="flex items-center gap-1">
          <button type="button" className={btn} disabled={busy || count === 0} onClick={onAction}>
            {action}
          </button>
          <button
            type="button"
            className={`${btn} text-error-border`}
            disabled={busy || count === 0}
            onClick={onDelete}
          >
            Delete
          </button>
          <button type="button" className={btn} disabled={busy} onClick={onClear}>
            Clear
          </button>
        </div>
      </div>
    </div>
  );
}
