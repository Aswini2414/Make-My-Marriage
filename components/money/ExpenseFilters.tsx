"use client";

import { DateField } from "@/components/form/DateField";
import { InlineSelect } from "@/components/form/InlineSelect";
import { CloseOutlineIcon, SearchIcon } from "@/components/icons";
import {
  type ExpenseFilterState,
  type FilterKey,
  filterChips,
  hasActiveFilters,
} from "@/modules/money/format";
import {
  CATEGORY_LABELS,
  EXPENSE_CATEGORIES,
  MODE_LABELS,
  PAYMENT_MODES,
} from "@/modules/money/schema";

type Props = {
  /** The search box's own text, which updates as you type. */
  query: string;
  filters: ExpenseFilterState;
  events: { id: string; name: string }[];
  payers: string[];
  /** Today (India time), for the date pickers. */
  today: string;
  onQuery: (query: string) => void;
  /** Applies one or more changed filters. */
  onChange: (patch: Partial<ExpenseFilterState>) => void;
  /** Takes one active filter off (a chip's ×). */
  onRemove: (key: FilterKey) => void;
  onClear: () => void;
};

/** Search, Category, Event, Mode, Paid by and the date range, then a chip for each active one. */
export function ExpenseFilters({
  query,
  filters,
  events,
  payers,
  today,
  onQuery,
  onChange,
  onRemove,
  onClear,
}: Props) {
  // A payer in the address bar that no expense uses any more still shows as chosen.
  const payerOptions =
    filters.paidBy && !payers.includes(filters.paidBy) ? [...payers, filters.paidBy] : payers;
  const chips = filterChips(filters, events);
  return (
    <div className="flex flex-col gap-3" role="search" aria-label="Filter expenses">
      <div className="grid grid-cols-2 gap-2 lg:flex lg:items-center lg:gap-3">
        <div className="relative col-span-2 min-w-0 lg:flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-ink-secondary" />
          <input
            type="search"
            aria-label="Search notes"
            placeholder="Search notes"
            autoComplete="off"
            maxLength={100}
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            className="h-11 w-full rounded-input border border-border bg-surface pr-3 pl-10 text-sm text-ink transition-colors placeholder:text-ink-secondary/70 focus:border-plum focus:ring-[3px] focus:ring-plum/12 focus:outline-none"
          />
        </div>
        <InlineSelect
          label="Category:"
          value={filters.category ?? ""}
          onChange={(category) =>
            onChange({ category: (category || undefined) as ExpenseFilterState["category"] })
          }
          options={[
            { value: "", label: "All" },
            ...EXPENSE_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABELS[c] })),
          ]}
        />
        <InlineSelect
          label="Event:"
          value={filters.eventId ?? ""}
          onChange={(eventId) => onChange({ eventId: eventId || undefined })}
          options={[
            { value: "", label: "All events" },
            ...events.map((e) => ({ value: e.id, label: e.name })),
          ]}
        />
        <InlineSelect
          label="Mode:"
          value={filters.mode ?? ""}
          onChange={(mode) => onChange({ mode: (mode || undefined) as ExpenseFilterState["mode"] })}
          options={[
            { value: "", label: "All" },
            ...PAYMENT_MODES.map((m) => ({ value: m, label: MODE_LABELS[m] })),
          ]}
        />
        <InlineSelect
          label="Paid by:"
          value={filters.paidBy ?? ""}
          onChange={(paidBy) => onChange({ paidBy: paidBy || undefined })}
          options={[
            { value: "", label: "Anyone" },
            ...payerOptions.map((p) => ({ value: p, label: p })),
          ]}
        />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:max-w-[420px]">
        <DateField
          id="filter-from"
          caps
          label="From"
          placeholder="Any date"
          value={filters.from ?? ""}
          today={today}
          max={filters.to}
          onChange={(from) => onChange({ from })}
        />
        <DateField
          id="filter-to"
          caps
          label="To"
          placeholder="Any date"
          value={filters.to ?? ""}
          today={today}
          min={filters.from}
          onChange={(to) => onChange({ to })}
        />
      </div>

      {hasActiveFilters(filters) && (
        <div className="flex flex-wrap items-center gap-2" aria-label="Active filters" role="group">
          {chips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex max-w-full items-center gap-1 rounded-full bg-lilac py-1 pr-1 pl-3 text-xs font-medium text-plum"
            >
              <span className="truncate">{chip.label}</span>
              <button
                type="button"
                aria-label={`Remove filter ${chip.label}`}
                onClick={() => onRemove(chip.key)}
                className="flex size-6 items-center justify-center rounded-full hover:bg-plum/10"
              >
                <CloseOutlineIcon className="size-4" />
              </button>
            </span>
          ))}
          <button
            type="button"
            onClick={onClear}
            className="flex min-h-11 items-center px-1 text-[13px] text-ink-secondary underline underline-offset-4 hover:text-ink"
          >
            Clear filters
          </button>
        </div>
      )}
    </div>
  );
}
