"use client";

import { useState } from "react";
import { FormBanner } from "@/components/form/FormBanner";
import { Modal } from "@/components/ui/Modal";
import { deleteJson } from "@/lib/api-client";

type Props = {
  /** "Delete this expense?" */
  title: string;
  /** What will be removed, so the right one is deleted. */
  line: string;
  /** "Keep expense" */
  keepLabel: string;
  /** "Delete expense" */
  deleteLabel: string;
  /** The API path to DELETE. */
  path: string;
  onClose: () => void;
  onDeleted: () => void;
};

/** A delete confirmation in the muted maroon. Shared by Expenses and Gifts. */
export function ConfirmDeleteModal({
  title,
  line,
  keepLabel,
  deleteLabel,
  path,
  onClose,
  onDeleted,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function remove() {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    const result = await deleteJson(path);
    setBusy(false);
    // Already gone (deleted in another tab or by another member): the list should drop it too.
    if (result.ok || result.error.code === "NOT_FOUND") onDeleted();
    else setError(result.error.message);
  }

  return (
    <Modal label={title} onClose={() => !busy && onClose()}>
      <h2 className="mb-2 font-display text-[28px] leading-tight text-ink">{title}</h2>
      <p className="mb-6 text-sm leading-relaxed text-ink-body">{line}</p>
      {error && <FormBanner className="mb-4">{error}</FormBanner>}
      <div className="flex items-center justify-end gap-3">
        <button
          type="button"
          data-autofocus
          onClick={onClose}
          disabled={busy}
          className="flex h-11 items-center rounded-full border border-border bg-surface px-5 text-[13px] font-medium text-ink transition-colors hover:bg-ivory disabled:pointer-events-none disabled:opacity-50"
        >
          {keepLabel}
        </button>
        <button
          type="button"
          onClick={() => void remove()}
          disabled={busy}
          className="flex h-11 items-center rounded-full bg-error px-5 text-[13px] font-medium whitespace-nowrap text-surface transition-opacity hover:opacity-90 disabled:pointer-events-none disabled:opacity-50"
        >
          {busy ? "Deleting…" : deleteLabel}
        </button>
      </div>
    </Modal>
  );
}
