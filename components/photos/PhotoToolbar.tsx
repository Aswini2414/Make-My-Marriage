"use client";

import type { FilterChip } from "@/modules/photos/format";
import type { PhotoFilter } from "@/modules/photos/types";
import { Switch } from "./Switch";

/**
 * "Download all (zip)" comes in step 8D, with the zip itself. It renders nothing now, so the
 * toolbar's place for it is already named and the page needs no change then.
 */
export function DownloadAllPlaceholder(): null {
  return null;
}

/** Event chips, the Select toggle and the Show hidden switch. */
export function PhotoToolbar({
  chips,
  filter,
  onFilter,
  selecting,
  onToggleSelect,
  showHidden,
  onShowHidden,
}: {
  chips: FilterChip[];
  filter: PhotoFilter;
  onFilter: (key: PhotoFilter) => void;
  selecting: boolean;
  onToggleSelect: () => void;
  showHidden: boolean;
  onShowHidden: (next: boolean) => void;
}) {
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div
        role="group"
        aria-label="Show photos from"
        className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0"
      >
        {chips.map((chip) => {
          const on = chip.key === filter;
          return (
            <button
              key={chip.key}
              type="button"
              aria-pressed={on}
              onClick={() => onFilter(chip.key)}
              className={`flex h-9 shrink-0 items-center rounded-full border px-4 text-[13px] font-medium transition-colors ${
                on
                  ? "border-border bg-lilac text-plum"
                  : "border-border bg-surface text-ink-body hover:bg-ivory"
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>
      <div className="flex shrink-0 items-center gap-4">
        <label className="flex items-center gap-2 text-[13px] text-ink">
          <Switch checked={showHidden} onChange={onShowHidden} label="Show hidden" />
          Show hidden
        </label>
        <button
          type="button"
          aria-pressed={selecting}
          data-focus-return="select"
          onClick={onToggleSelect}
          className={`flex h-9 items-center rounded-full border px-5 text-[13px] font-medium transition-colors ${
            selecting
              ? "border-plum bg-plum text-ivory"
              : "border-border bg-surface text-ink hover:bg-ivory"
          }`}
        >
          {selecting ? "Done" : "Select"}
        </button>
        <DownloadAllPlaceholder />
      </div>
    </div>
  );
}
