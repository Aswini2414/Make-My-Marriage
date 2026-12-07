"use client";

import { deleteSummaryLine } from "@/modules/money/format";
import type { ExpenseItem } from "@/modules/money/types";
import { ConfirmDeleteModal } from "./ConfirmDeleteModal";

type Props = {
  expense: ExpenseItem;
  onClose: () => void;
  onDeleted: (id: string) => void;
};

/** "Delete this expense?" with what it was, so the right one is removed. */
export function DeleteExpenseModal({ expense, onClose, onDeleted }: Props) {
  return (
    <ConfirmDeleteModal
      title="Delete this expense?"
      line={deleteSummaryLine(expense)}
      keepLabel="Keep expense"
      deleteLabel="Delete expense"
      path={`/api/expenses/${expense.id}`}
      onClose={onClose}
      onDeleted={() => onDeleted(expense.id)}
    />
  );
}
