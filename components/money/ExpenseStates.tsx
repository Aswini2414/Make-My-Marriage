"use client";

import { Button } from "@/components/Button";
import { PaymentsIcon, PlusBoldIcon } from "@/components/icons";

/** The wedding has no expenses at all. */
export function ExpensesEmpty({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="mx-auto my-4 flex w-full max-w-[460px] flex-col items-center rounded-card border border-border bg-surface p-8 text-center shadow-card sm:p-12">
      <div className="mb-5 flex size-12 items-center justify-center rounded-full bg-lilac text-plum">
        <PaymentsIcon className="size-6" />
      </div>
      <h2 className="mb-2 font-display text-[32px] leading-tight text-ink">
        No expenses <em className="text-champagne-deep">yet</em>
      </h2>
      <p className="mb-7 text-sm leading-relaxed text-ink-secondary">
        Record what you spend as you go. There are no budgets here, just a clear log.
      </p>
      <Button size="lg" data-focus-return="add" onClick={onAdd}>
        <PlusBoldIcon className="size-4" />
        Add expense
      </Button>
    </div>
  );
}

/** Filters leave nothing. Not the first-time empty state: expenses exist. */
export function NoMatchingExpenses({ what = "expenses" }: { what?: string }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
      <h2 className="font-display text-2xl text-plum">No {what} match these filters</h2>
      <p className="text-sm text-ink-body">
        Try a different search, remove a filter, or use Clear filters above.
      </p>
    </div>
  );
}

/** Grey bars where the rows will be, while a page loads. */
export function ExpensesSkeleton({ what = "expenses" }: { what?: string }) {
  return (
    <div
      role="status"
      aria-label={`Loading ${what}`}
      className="animate-pulse divide-y divide-border"
    >
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="flex items-center gap-4 px-5 py-4">
          <div className="h-4 w-20 rounded bg-lilac" />
          <div className="h-5 w-24 rounded-full bg-lilac" />
          <div className="h-4 flex-1 rounded bg-lilac/70" />
          <div className="h-4 w-20 rounded bg-lilac" />
        </div>
      ))}
    </div>
  );
}

/** The list could not be loaded. */
export function ExpensesError({
  message,
  onRetry,
  what = "expenses",
}: {
  message: string;
  onRetry: () => void;
  what?: string;
}) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-6 py-14 text-center">
      <h2 className="font-display text-2xl text-plum">We couldn&apos;t load your {what}</h2>
      <p className="max-w-sm text-sm text-ink-body">{message}</p>
      <Button variant="outline" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}
