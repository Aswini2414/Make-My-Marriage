"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/Button";
import { PlusBoldIcon } from "@/components/icons";
import { ExportButton } from "@/components/money/ExportButton";
import {
  ExpensesError,
  ExpensesSkeleton,
  NoMatchingExpenses,
} from "@/components/money/ExpenseStates";
import { useFocusReturn } from "@/components/money/useFilteredList";
import { getJson } from "@/lib/api-client";
import { showingText } from "@/modules/guests/format";
import {
  clearFilter,
  exportPath,
  hasActiveFilters,
  PAGE_SIZE,
  pageOf,
  type VendorFilterState,
} from "@/modules/vendors/format";
import type { VendorCategory } from "@/modules/vendors/schema";
import type { VendorItem, VendorList, VendorOptions, VendorSummary } from "@/modules/vendors/types";
import { DeleteVendorModal } from "./DeleteVendorModal";
import { VendorDrawer } from "./VendorDrawer";
import { VendorFilters } from "./VendorFilters";
import { StatusChips, VendorsHeader, VendorSummaryCards } from "./VendorParts";
import { VendorCards, VendorTable } from "./VendorRows";
import { VendorsEmpty } from "./VendorStates";
import { useVendorList } from "./useVendorList";

type Props = {
  /** The page the address bar asked for, loaded on the server. */
  initial: { list: VendorList; filters: VendorFilterState };
  summary: VendorSummary;
  options: VendorOptions;
  events: { id: string; name: string }[];
};

type Panel = { kind: "add" } | { kind: "edit"; vendor: VendorItem };

/** The My vendors page: numbers, filters in the address bar, the list and its panels. */
export function VendorsView({
  initial,
  summary: initialSummary,
  options: initialOptions,
  events,
}: Props) {
  const [summary, setSummary] = useState(initialSummary);
  const [options, setOptions] = useState(initialOptions);
  const [panel, setPanel] = useState<Panel>();
  const [deleting, setDeleting] = useState<VendorItem>();

  const refreshAside = useCallback(async () => {
    const [s, o] = await Promise.all([
      getJson<VendorSummary>("/api/vendors/summary"),
      getJson<VendorOptions>("/api/vendors/options"),
    ]);
    if (s.ok) setSummary(s.data);
    if (o.ok) setOptions(o.data);
  }, []);

  const dialogOpen = !!panel || !!deleting;
  const {
    list,
    listKey,
    filters,
    query,
    loading,
    loadError,
    notice,
    setNotice,
    load,
    apply,
    refresh,
    settlePage,
    changeQuery,
    dropQuery,
    clearFilters,
  } = useVendorList({ initial, refreshAside, idle: !dialogOpen });
  const returnToRef = useFocusReturn(dialogOpen);

  const openPanel = (next: Panel, from: string) => {
    returnToRef.current = from;
    setPanel(next);
  };

  const view = pageOf(list.items, filters.page);
  // Re-checked when a load finishes too: settlePage ignores a list loaded for other filters.
  useEffect(() => settlePage(view.page), [view.page, listKey, loading, settlePage]);

  const filtered = hasActiveFilters(filters);
  const nothingAtAll = summary.vendorCount === 0 && list.count === 0 && !filtered;
  const rowProps = {
    items: view.rows,
    onEdit: (vendor: VendorItem) => openPanel({ kind: "edit", vendor }, vendor.id),
    onDelete: (vendor: VendorItem) => {
      returnToRef.current = vendor.id;
      setDeleting(vendor);
    },
  };
  const showing = showingText(view.page, PAGE_SIZE, view.rows.length, list.count);

  return (
    <main className="flex flex-1 flex-col gap-6 px-4 py-6 sm:gap-8 sm:p-8">
      <VendorsHeader active="mine">
        <ExportButton path={exportPath(filters)} fallbackName="make-my-marriage-vendors.xlsx" />
        <Button data-focus-return="add" onClick={() => openPanel({ kind: "add" }, "add")}>
          <PlusBoldIcon className="size-3.5" />
          Add vendor
        </Button>
      </VendorsHeader>

      {nothingAtAll ? (
        <VendorsEmpty onAdd={() => openPanel({ kind: "add" }, "add")} />
      ) : (
        <>
          <VendorSummaryCards summary={summary} />

          <div className="flex flex-col gap-4 sm:gap-5">
            <StatusChips
              counts={list.statusCounts}
              active={filters.status}
              onChange={(status) => apply({ ...filters, status, page: 1 })}
            />
            <VendorFilters
              query={query}
              filters={filters}
              cities={options.cities}
              categories={options.categories as VendorCategory[]}
              onQuery={changeQuery}
              onChange={(patch) => apply({ ...filters, ...patch, page: 1 })}
              onRemove={(key) => {
                if (key === "q") dropQuery();
                apply(clearFilter(filters, key));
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
                loading && view.rows.length > 0 ? "opacity-60" : ""
              }`}
            >
              {loadError ? (
                <ExpensesError
                  what="vendors"
                  message={loadError}
                  onRetry={() => void load(filters)}
                />
              ) : loading && view.rows.length === 0 ? (
                <ExpensesSkeleton what="vendors" />
              ) : view.rows.length === 0 ? (
                filtered ? (
                  <NoMatchingExpenses what="vendors" />
                ) : (
                  <p className="px-6 py-14 text-center text-sm text-ink-secondary">
                    No vendors on this page.
                  </p>
                )
              ) : (
                <>
                  <VendorTable {...rowProps} />
                  <VendorCards {...rowProps} />
                </>
              )}
            </div>

            {view.rows.length > 0 && !loadError && (
              <div className="flex flex-wrap items-center justify-between gap-3 text-[13px] text-ink-secondary">
                <p role="status" aria-live="polite">
                  {showing}
                </p>
                {view.pages > 1 && (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      disabled={loading || view.page <= 1}
                      onClick={() => apply({ ...filters, page: view.page - 1 })}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={loading || view.page >= view.pages}
                      onClick={() => apply({ ...filters, page: view.page + 1 })}
                    >
                      Next
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {panel && (
        <VendorDrawer
          vendor={panel.kind === "edit" ? panel.vendor : undefined}
          events={events}
          onClose={() => setPanel(undefined)}
          onSaved={() => {
            setNotice(panel.kind === "edit" ? "Vendor updated." : "Vendor added.");
            setPanel(undefined);
            void refresh();
          }}
          onDelete={
            panel.kind === "edit"
              ? () => {
                  const vendor = panel.vendor;
                  setPanel(undefined);
                  returnToRef.current = vendor.id;
                  setDeleting(vendor);
                }
              : undefined
          }
        />
      )}
      {deleting && (
        <DeleteVendorModal
          vendor={deleting}
          onClose={() => setDeleting(undefined)}
          onDeleted={() => {
            setNotice("Vendor deleted.");
            setDeleting(undefined);
            void refresh();
          }}
        />
      )}
    </main>
  );
}
