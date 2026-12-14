"use client";

import type { ReactNode } from "react";
import { FormBanner } from "@/components/form/FormBanner";
import { Modal } from "./Modal";

type Props = {
  title: string;
  children: ReactNode;
  /** The safe choice, such as "Keep published". */
  keepLabel: string;
  /** The risky choice, such as "Unpublish". Shown in the muted maroon. */
  confirmLabel: string;
  busy?: boolean;
  error?: string;
  onKeep: () => void;
  onConfirm: () => void;
};

/** A two-button question in a dialog. Escape and the backdrop choose the safe option. */
export function ConfirmModal({
  title,
  children,
  keepLabel,
  confirmLabel,
  busy,
  error,
  onKeep,
  onConfirm,
}: Props) {
  return (
    <Modal label={title} onClose={() => !busy && onKeep()}>
      <h2 className="mb-2 font-display text-[28px] leading-tight text-ink">{title}</h2>
      <div className="mb-6 text-sm leading-relaxed text-ink-body">{children}</div>
      {error && <FormBanner className="mb-4">{error}</FormBanner>}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <button
          type="button"
          data-autofocus
          onClick={onKeep}
          disabled={busy}
          className="flex h-11 items-center rounded-full border border-border bg-surface px-5 text-[13px] font-medium text-ink transition-colors hover:bg-ivory disabled:pointer-events-none disabled:opacity-50"
        >
          {keepLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className="flex h-11 items-center rounded-full bg-error px-5 text-[13px] font-medium whitespace-nowrap text-surface transition-opacity hover:opacity-90 disabled:pointer-events-none disabled:opacity-50"
        >
          {busy ? "Working…" : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
