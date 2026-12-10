"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/Button";
import { PlusBoldIcon } from "@/components/icons";
import { getJson } from "@/lib/api-client";
import { formatPaise } from "@/lib/money";
import { CATEGORY_LABELS } from "@/modules/money/schema";
import { ReceiptViewer } from "./receipt/ReceiptViewer";
import { showingText } from "@/modules/guests/format";
import {
  clearFilter,
  dropUnknownEvent,
  dropUnknownVendor,
  type ExpenseFilterState,
  expenseFiltersToQuery,
  exportPath,
  hasActiveFilters,
  listQuery,
  NO_FILTERS,
  PAGE_SIZE,
  parseExpenseFilters,
  totalLabel,
} from "@/modules/money/format";
import type { ExpenseItem, ExpenseList, ExpenseSummary } from "@/modules/money/types";
import { DeleteExpenseModal } from "./DeleteExpenseModal";
import { ExpenseDrawer } from "./ExpenseDrawer";
import { ExpenseFilters } from "./ExpenseFilters";
import { ExpenseCards, ExpenseTable } from "./ExpenseRows";
import {
  ExpensesEmpty,
  ExpensesError,
  ExpensesSkeleton,
  NoMatchingExpenses,
} from "./ExpenseStates";
import { ExportButton } from "./ExportButton";
import { MoneyHeader } from "./MoneyHeader";
import { SummaryCards } from "./SummaryCards";
import { useFilteredList, useFocusReturn } from "./useFilteredList";
import { WhereMoneyWent } from "./WhereMoneyWent";

type Props = {
  /** The page the address bar asked for, loaded on the server. */
  initial: { list: ExpenseList; filters: ExpenseFilterState; cursors: (string | undefined)[] };
  summary: ExpenseSummary;
  events: { id: string; name: string }[];
  /** This wedding's vendors, for the filter and the Vendor field. */
  vendors: { id: string; name: string }[];
  /**
   * "Add payment" on a vendor's page: open the Add panel at once with this vendor chosen. The
   * server has already checked the vendor is this wedding's.
   */
  autoAdd?: { vendorId: string };
  payers: string[];
  /** Today in India time, so the server and the browser agree on the default date. */
  today: string;
};

/** `vendorId` presets the Vendor field: only for the panel an "Add payment" link opened. */
type Panel = { kind: "add"; vendorId?: string } | { kind: "edit"; expense: ExpenseItem };

/** The Money page, Expenses tab: numbers, filters in the address bar, the log and its panels. */
export function ExpensesView({
  initial,
  summary: initialSummary,
  events,
  vendors,
  autoAdd,
  payers: initialPayers,
  today,
}: Props) {
  // The summary and the panel always cover the whole wedding: the summary API takes no filters.
  const [summary, setSummary] = useState(initialSummary);
  const [payers, setPayers] = useState(initialPayers);
  const [panel, setPanel] = useState<Panel | undefined>(() =>
    autoAdd ? { kind: "add", vendorId: autoAdd.vendorId } : undefined,
  );
  const [deleting, setDeleting] = useState<ExpenseItem>();
  const [viewing, setViewing] = useState<ExpenseItem>();

  const refreshAside = useCallback(async () => {
    const [s, p] = await Promise.all([
      getJson<ExpenseSummary>("/api/expenses/summary"),
      getJson<{ items: string[] }>("/api/expenses/payers"),
    ]);
    if (s.ok) setSummary(s.data);
    if (p.ok) setPayers(p.data.items);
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
  } = useFilteredList<ExpenseFilterState, ExpenseList>({
    initial,
    endpoint: "/api/expenses",
    toQuery: expenseFiltersToQuery,
    listQuery,
    fromSearch: (search) =>
      dropUnknownVendor(
        dropUnknownEvent(parseExpenseFilters(new URLSearchParams(search)), events),
        vendors,
      ),
    none: NO_FILTERS,
    refreshAside,
    idle: !dialogOpen,
    what: "expenses",
  });
  const returnToRef = useFocusReturn(dialogOpen);

  // The "Add payment" link is used once: drop it from the address bar so a reload or going Back
  // here does not open the panel again (and invite a second payment).
  useEffect(() => {
    if (!autoAdd) return;
    returnToRef.current = "add";
    const url = new URL(window.location.href);
    url.searchParams.delete("addExpense");
    url.searchParams.delete("vendorId");
    if (url.href !== window.location.href) window.history.replaceState(null, "", url);
    // Once, for the page as the server rendered it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openPanel = (next: Panel, from: string) => {
    returnToRef.current = from;
    setPanel(next);
  };

  const items = list.items;
  const filtered = hasActiveFilters(filters);
  const nothingAtAll = summary.count === 0 && list.count === 0 && !filtered;
  const rowProps = {
    items,
    onEdit: (expense: ExpenseItem) => openPanel({ kind: "edit", expense }, expense.id),
    onDelete: (expense: ExpenseItem) => {
      returnToRef.current = expense.id;
      setDeleting(expense);
    },
    onViewReceipt: (expense: ExpenseItem) => setViewing(expense),
  };
  const lastPage = !list.nextCursor;
  const showing = showingText(listPage, PAGE_SIZE, items.length, list.count);

  return (
    <main className="flex flex-1 flex-col gap-6 px-4 py-6 sm:gap-8 sm:p-8">
      <MoneyHeader active="expenses">
        <ExportButton path={exportPath(filters)} fallbackName="make-my-marriage-expenses.xlsx" />
        <Button data-focus-return="add" onClick={() => openPanel({ kind: "add" }, "add")}>
          <PlusBoldIcon className="size-3.5" />
          Add expense
        </Button>
      </MoneyHeader>

      <SummaryCards summary={summary} />
      <WhereMoneyWent summary={summary} filtered={filtered} />

      {nothingAtAll ? (
        <ExpensesEmpty onAdd={() => openPanel({ kind: "add" }, "add")} />
      ) : (
        <div className="flex flex-col gap-4 sm:gap-5">
          <ExpenseFilters
            query={query}
            filters={filters}
            events={events}
            vendors={vendors}
            payers={payers}
            today={today}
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
              loading && items.length > 0 ? "opacity-60" : ""
            }`}
          >
            {loadError ? (
              <ExpensesError
                message={loadError}
                onRetry={() => void load(filters, { fresh: true })}
              />
            ) : loading && items.length === 0 ? (
              <ExpensesSkeleton />
            ) : items.length === 0 ? (
              filtered ? (
                <NoMatchingExpenses />
              ) : (
                <p className="px-6 py-14 text-center text-sm text-ink-secondary">
                  No expenses on this page.
                </p>
              )
            ) : (
              <>
                <ExpenseTable {...rowProps} />
                <ExpenseCards {...rowProps} />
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
              <p className="w-full text-right font-medium text-ink tabular-nums sm:w-auto">
                {totalLabel(filtered)}: {formatPaise(list.totalPaise)}
              </p>
            </div>
          )}
        </div>
      )}

      {panel && (
        <ExpenseDrawer
          expense={panel.kind === "edit" ? panel.expense : undefined}
          events={events}
          vendors={vendors}
          defaultVendorId={panel.kind === "add" ? panel.vendorId : undefined}
          payers={payers}
          today={today}
          onClose={() => setPanel(undefined)}
          onSaved={() => {
            setNotice(panel.kind === "edit" ? "Expense updated." : "Expense added.");
            setPanel(undefined);
            void refresh();
          }}
          onDelete={
            panel.kind === "edit"
              ? () => {
                  const expense = panel.expense;
                  setPanel(undefined);
                  returnToRef.current = expense.id;
                  setDeleting(expense);
                }
              : undefined
          }
        />
      )}
      {viewing?.receiptFileId && (
        <ReceiptViewer
          fileId={viewing.receiptFileId}
          label={`Receipt for ${CATEGORY_LABELS[viewing.category]} ${formatPaise(viewing.amountPaise)}`}
          onClose={() => setViewing(undefined)}
        />
      )}
      {deleting && (
        <DeleteExpenseModal
          expense={deleting}
          onClose={() => setDeleting(undefined)}
          onDeleted={() => {
            setNotice("Expense deleted.");
            setDeleting(undefined);
            void refresh();
          }}
        />
      )}
    </main>
  );
}
