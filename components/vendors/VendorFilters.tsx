"use client";

import { InlineSelect } from "@/components/form/InlineSelect";
import { FilterChips } from "@/components/money/FilterChips";
import { SearchBox } from "@/components/money/SearchBox";
import {
  type FilterKey,
  filterChips,
  hasActiveFilters,
  type VendorFilterState,
} from "@/modules/vendors/format";
import { VENDOR_CATEGORY_LABELS, type VendorCategory } from "@/modules/vendors/schema";

type Props = {
  /** The search box's own text, which updates as you type. */
  query: string;
  filters: VendorFilterState;
  /** The cities and categories this wedding's vendors use. */
  cities: string[];
  categories: VendorCategory[];
  onQuery: (query: string) => void;
  onChange: (patch: Partial<VendorFilterState>) => void;
  onRemove: (key: FilterKey) => void;
  onClear: () => void;
};

/** Search by name, the category and city dropdowns, then a lilac chip for each active filter. */
export function VendorFilters({
  query,
  filters,
  cities,
  categories,
  onQuery,
  onChange,
  onRemove,
  onClear,
}: Props) {
  // A value in the address bar that no vendor uses any more still shows as chosen.
  const cityOptions =
    filters.city && !cities.includes(filters.city) ? [...cities, filters.city] : cities;
  const categoryOptions =
    filters.category && !categories.includes(filters.category)
      ? [...categories, filters.category]
      : categories;
  return (
    <div className="flex flex-col gap-3" role="search" aria-label="Filter vendors">
      <div className="grid grid-cols-2 gap-2 lg:flex lg:items-center lg:gap-3">
        <SearchBox
          label="Search by name"
          placeholder="Search by name"
          value={query}
          onChange={onQuery}
        />
        <InlineSelect
          tall
          label="Category:"
          value={filters.category ?? ""}
          onChange={(category) =>
            onChange({ category: (category || undefined) as VendorCategory | undefined })
          }
          options={[
            { value: "", label: "All categories" },
            ...categoryOptions.map((c) => ({ value: c, label: VENDOR_CATEGORY_LABELS[c] })),
          ]}
        />
        <InlineSelect
          tall
          label="City:"
          value={filters.city ?? ""}
          onChange={(city) => onChange({ city: city || undefined })}
          options={[
            { value: "", label: "All cities" },
            ...cityOptions.map((c) => ({ value: c, label: c })),
          ]}
        />
      </div>
      {hasActiveFilters(filters) && (
        <FilterChips chips={filterChips(filters)} onRemove={onRemove} onClear={onClear} />
      )}
    </div>
  );
}
