"use client";

import { InlineSelect } from "@/components/form/InlineSelect";
import {
  type GiftFilterKey,
  type GiftFilterState,
  giftFilterChips,
  hasActiveGiftFilters,
  pendingLine,
} from "@/modules/money/giftFormat";
import { FilterChips } from "../FilterChips";
import { SearchBox } from "../SearchBox";

type Props = {
  /** The search box's own text, which updates as you type. */
  query: string;
  filters: GiftFilterState;
  events: { id: string; name: string }[];
  /** Gifts matching the filters, for the line beside the chips while Pending is on. */
  matching: number;
  onQuery: (query: string) => void;
  /** Applies one or more changed filters. */
  onChange: (patch: Partial<GiftFilterState>) => void;
  onRemove: (key: GiftFilterKey) => void;
  onClear: () => void;
};

/** Search, Event, Type and Return gift, then a chip for each active one. */
export function GiftFilters({
  query,
  filters,
  events,
  matching,
  onQuery,
  onChange,
  onRemove,
  onClear,
}: Props) {
  return (
    <div className="flex flex-col gap-3" role="search" aria-label="Filter gifts">
      <div className="grid grid-cols-2 gap-2 lg:flex lg:items-center lg:gap-3">
        <SearchBox
          label="Search by giver or note"
          placeholder="Search by giver or note"
          value={query}
          onChange={onQuery}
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
          label="Type:"
          value={filters.type ?? ""}
          onChange={(type) => onChange({ type: (type || undefined) as GiftFilterState["type"] })}
          options={[
            { value: "", label: "All" },
            { value: "cash", label: "Cash" },
            { value: "item", label: "Item" },
          ]}
        />
        <InlineSelect
          tall
          label="Return gift:"
          value={filters.returnGift ?? ""}
          onChange={(returnGift) =>
            onChange({ returnGift: (returnGift || undefined) as GiftFilterState["returnGift"] })
          }
          options={[
            { value: "", label: "All" },
            { value: "done", label: "Done" },
            { value: "pending", label: "Pending" },
          ]}
        />
      </div>

      {hasActiveGiftFilters(filters) && (
        <FilterChips
          chips={giftFilterChips(filters, events)}
          onRemove={onRemove}
          onClear={onClear}
          aside={filters.returnGift === "pending" ? pendingLine(matching) : undefined}
        />
      )}
    </div>
  );
}
