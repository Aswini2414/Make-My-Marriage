"use client";

import { DateField } from "@/components/form/DateField";
import { InlineSelect } from "@/components/form/InlineSelect";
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
import { FilterChips } from "./FilterChips";
import { SearchBox } from "./SearchBox";

type Props = {
  /** The search box's own text, which updates as you type. */
  query: string;
  filters: ExpenseFilterState;
  events: { id: string; name: string }[];
  vendors?: { id: string; name: string }[];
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
  vendors = [],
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
  const chips = filterChips(filters, events, vendors);
  return (
    <div className="flex flex-col gap-3" role="search" aria-label="Filter expenses">
      <div className="grid grid-cols-2 gap-2 lg:flex lg:items-center lg:gap-3">
        <SearchBox
          label="Search notes"
          placeholder="Search notes"
          value={query}
          onChange={onQuery}
        />
        <InlineSelect
          tall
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
          tall
          label="Event:"
          value={filters.eventId ?? ""}
          onChange={(eventId) => onChange({ eventId: eventId || undefined })}
          options={[
            { value: "", label: "All events" },
            ...events.map((e) => ({ value: e.id, label: e.name })),
          ]}
        />
        <InlineSelect
          tall
          label="Vendor:"
          value={filters.vendorId ?? ""}
          onChange={(vendorId) => onChange({ vendorId: vendorId || undefined })}
          options={[
            { value: "", label: "All vendors" },
            ...vendors.map((v) => ({ value: v.id, label: v.name })),
          ]}
        />
        <InlineSelect
          tall
          label="Mode:"
          value={filters.mode ?? ""}
          onChange={(mode) => onChange({ mode: (mode || undefined) as ExpenseFilterState["mode"] })}
          options={[
            { value: "", label: "All" },
            ...PAYMENT_MODES.map((m) => ({ value: m, label: MODE_LABELS[m] })),
          ]}
        />
        <InlineSelect
          tall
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
        <FilterChips chips={chips} onRemove={onRemove} onClear={onClear} />
      )}
    </div>
  );
}
