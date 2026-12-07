"use client";

import { useState } from "react";
import { FormBanner } from "@/components/form/FormBanner";
import { Modal } from "@/components/ui/Modal";
import { deleteJson } from "@/lib/api-client";
import { deleteSummaryLine } from "@/modules/money/format";
import type { ExpenseItem } from "@/modules/money/types";

type Props = {
  expense: ExpenseItem;
  onClose: () => void;
  onDeleted: (id: string) => void;
};

/** "Delete this expense?" with what it was, so the right one is removed. */
export function DeleteExpenseModal({ expense, onClose, onDeleted }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function remove() {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    const result = await deleteJson(`/api/expenses/${expense.id}`);
    setBusy(false);
    // Already gone (deleted in another tab or by another member): the list should drop it too.
    if (result.ok || result.error.code === "NOT_FOUND") onDeleted(expense.id);
    else setError(result.error.message);
  }

  return (
    <Modal label="Delete this expense?" onClose={() => !busy && onClose()}>
      <h2 className="mb-2 font-display text-[28px] leading-tight text-ink">Delete this expense?</h2>
      <p className="mb-6 text-sm leading-relaxed text-ink-body">{deleteSummaryLine(expense)}</p>
      {error && <FormBanner className="mb-4">{error}</FormBanner>}
      <div className="flex items-center justify-end gap-3">
        <button
          type="button"
          data-autofocus
          onClick={onClose}
          disabled={busy}
          className="flex h-11 items-center rounded-full border border-border bg-surface px-5 text-[13px] font-medium text-ink transition-colors hover:bg-ivory disabled:pointer-events-none disabled:opacity-50"
        >
          Keep expense
        </button>
        <button
          type="button"
          onClick={() => void remove()}
          disabled={busy}
          className="flex h-11 items-center rounded-full bg-error px-5 text-[13px] font-medium whitespace-nowrap text-surface transition-opacity hover:opacity-90 disabled:pointer-events-none disabled:opacity-50"
        >
          {busy ? "Deleting…" : "Delete expense"}
        </button>
      </div>
    </Modal>
  );
}
