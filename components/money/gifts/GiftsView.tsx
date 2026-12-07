"use client";

import { useCallback, useState } from "react";
import { Button } from "@/components/Button";
import { PlusBoldIcon } from "@/components/icons";
import { getJson } from "@/lib/api-client";
import { formatPaise } from "@/lib/money";
import { showingText } from "@/modules/guests/format";
import {
  clearGiftFilter,
  dropUnknownGiftEvent,
  GIFT_PAGE_SIZE,
  type GiftFilterState,
  giftDeleteLine,
  giftExportPath,
  giftFiltersToQuery,
  giftListQuery,
  hasActiveGiftFilters,
  NO_GIFT_FILTERS,
  parseGiftFilters,
} from "@/modules/money/giftFormat";
import type { GiftItem, GiftList, GiftSummary } from "@/modules/money/types";
import { ConfirmDeleteModal } from "../ConfirmDeleteModal";
import { ExpensesError, ExpensesSkeleton, NoMatchingExpenses } from "../ExpenseStates";
import { ExportButton } from "../ExportButton";
import { MoneyHeader } from "../MoneyHeader";
import { useFilteredList, useFocusReturn } from "../useFilteredList";
import { GiftDrawer } from "./GiftDrawer";
import { GiftFilters } from "./GiftFilters";
import { GiftCards, GiftTable } from "./GiftRows";
import { GiftsEmpty } from "./GiftsEmpty";
import { GiftSummaryCards } from "./GiftSummaryCards";

type Props = {
  /** The page the address bar asked for, loaded on the server. */
  initial: { list: GiftList; filters: GiftFilterState; cursors: (string | undefined)[] };
  summary: GiftSummary;
  events: { id: string; name: string }[];
};

type Panel = { kind: "add" } | { kind: "edit"; gift: GiftItem };

/** The Money page, Gifts tab: numbers, filters in the address bar, the log and its panels. */
export function GiftsView({ initial, summary: initialSummary, events }: Props) {
  // The cards always cover the whole wedding: the summary API takes no filters.
  const [summary, setSummary] = useState(initialSummary);
  const [panel, setPanel] = useState<Panel>();
  const [deleting, setDeleting] = useState<GiftItem>();

  const refreshAside = useCallback(async () => {
    const s = await getJson<GiftSummary>("/api/gifts/summary");
    if (s.ok) setSummary(s.data);
  }, []);

  const dialogOpen = !!panel || !!deleting;
  const {
    list,
    listPage,
    filters,
    query,
    loading,
    loadError,
    notice,
    setNotice,
    load,
    apply,
    refresh,
    changeQuery,
    dropQuery,
    clearFilters,
  } = useFilteredList<GiftFilterState, GiftList>({
    initial,
    endpoint: "/api/gifts",
    toQuery: giftFiltersToQuery,
    listQuery: giftListQuery,
    fromSearch: (search) =>
      dropUnknownGiftEvent(parseGiftFilters(new URLSearchParams(search)), events),
    none: NO_GIFT_FILTERS,
    refreshAside,
    idle: !dialogOpen,
    what: "gifts",
  });
  const returnToRef = useFocusReturn(dialogOpen);

  const openPanel = (next: Panel, from: string) => {
    returnToRef.current = from;
    setPanel(next);
  };

  const items = list.items;
  const filtered = hasActiveGiftFilters(filters);
  const nothingAtAll = summary.giftCount === 0 && list.count === 0 && !filtered;
  const rowProps = {
    items,
    onEdit: (gift: GiftItem) => openPanel({ kind: "edit", gift }, gift.id),
  };
  const lastPage = !list.nextCursor;
  const showing = showingText(listPage, GIFT_PAGE_SIZE, items.length, list.count);

  return (
    <main className="flex flex-1 flex-col gap-6 px-4 py-6 sm:gap-8 sm:p-8">
      <MoneyHeader
        active="gifts"
        title={
          <>
            Gifts and <em className="text-champagne-deep">blessings</em>
          </>
        }
        subtitle="Who gave what, and what you gave back."
      >
        <ExportButton path={giftExportPath(filters)} fallbackName="make-my-marriage-gifts.xlsx" />
        <Button data-focus-return="add" onClick={() => openPanel({ kind: "add" }, "add")}>
          <PlusBoldIcon className="size-3.5" />
          Add gift
        </Button>
      </MoneyHeader>

      <GiftSummaryCards summary={summary} />

      {nothingAtAll ? (
        <GiftsEmpty onAdd={() => openPanel({ kind: "add" }, "add")} />
      ) : (
        <div className="flex flex-col gap-4 sm:gap-5">
          <GiftFilters
            query={query}
            filters={filters}
            events={events}
            matching={list.count}
            onQuery={changeQuery}
            onChange={(patch) => apply({ ...filters, ...patch, page: 1 })}
            onRemove={(key) => {
              if (key === "q") dropQuery();
              apply(clearGiftFilter(filters, key));
            }}
            onClear={clearFilters}
          />

          {notice && (
            <p role="status" className="text-xs text-ink-secondary">
              {notice}
            </p>
          )}

          <div
            aria-busy={loading}
            className={`overflow-hidden rounded-card border border-border bg-surface shadow-card transition-opacity ${
              loading && items.length > 0 ? "opacity-60" : ""
            }`}
          >
            {loadError ? (
              <ExpensesError
                what="gifts"
                message={loadError}
                onRetry={() => void load(filters, { fresh: true })}
              />
            ) : loading && items.length === 0 ? (
              <ExpensesSkeleton what="gifts" />
            ) : items.length === 0 ? (
              filtered ? (
                <NoMatchingExpenses what="gifts" />
              ) : (
                <p className="px-6 py-14 text-center text-sm text-ink-secondary">
                  No gifts on this page.
                </p>
              )
            ) : (
              <>
                <GiftTable {...rowProps} />
                <GiftCards {...rowProps} />
              </>
            )}
          </div>

          {items.length > 0 && !loadError && (
            <div className="flex flex-wrap items-center justify-between gap-3 text-[13px] text-ink-secondary">
              <p role="status" aria-live="polite">
                {showing}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  disabled={loading || filters.page <= 1}
                  onClick={() => apply({ ...filters, page: filters.page - 1 })}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  disabled={loading || lastPage}
                  onClick={() => apply({ ...filters, page: filters.page + 1 })}
                >
                  Next
                </Button>
              </div>
              <p className="w-full text-right text-ink-body sm:w-auto sm:text-left">
                Cash received on these rows:{" "}
                <span className="font-medium text-ink tabular-nums">
                  {formatPaise(list.totalCashPaise)}
                </span>
              </p>
            </div>
          )}
        </div>
      )}

      {panel && (
        <GiftDrawer
          gift={panel.kind === "edit" ? panel.gift : undefined}
          events={events}
          onClose={() => setPanel(undefined)}
          onSaved={() => {
            setNotice(panel.kind === "edit" ? "Gift updated." : "Gift added.");
            setPanel(undefined);
            void refresh();
          }}
          onDelete={
            panel.kind === "edit"
              ? () => {
                  const gift = panel.gift;
                  setPanel(undefined);
                  returnToRef.current = gift.id;
                  setDeleting(gift);
                }
              : undefined
          }
        />
      )}
      {deleting && (
        <ConfirmDeleteModal
          title="Delete this gift?"
          line={giftDeleteLine(deleting)}
          keepLabel="Keep gift"
          deleteLabel="Delete gift"
          path={`/api/gifts/${deleting.id}`}
          onClose={() => setDeleting(undefined)}
          onDeleted={() => {
            setNotice("Gift deleted.");
            setDeleting(undefined);
            void refresh();
          }}
        />
      )}
    </main>
  );
}
