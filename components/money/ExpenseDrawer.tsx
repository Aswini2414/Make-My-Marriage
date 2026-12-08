"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { DateField } from "@/components/form/DateField";
import { FormBanner } from "@/components/form/FormBanner";
import { Select } from "@/components/form/Select";
import { TextArea } from "@/components/form/TextArea";
import { TextField } from "@/components/form/TextField";
import { DiscardPrompt } from "@/components/ui/DiscardPrompt";
import { Drawer } from "@/components/ui/Drawer";
import { useDiscardGuard } from "@/components/ui/useDiscardGuard";
import { patchJson, postJson } from "@/lib/api-client";
import { formatPaise } from "@/lib/money";
import {
  emptyForm,
  type ExpenseFormValues,
  formFromExpense,
  sameForm,
  toPayload,
  validateExpenseForm,
} from "@/modules/money/format";
import {
  CATEGORY_LABELS,
  EXPENSE_CATEGORIES,
  MAX_NOTE,
  MAX_PAID_BY,
  MODE_LABELS,
  PAYMENT_MODES,
} from "@/modules/money/schema";
import type { ExpenseItem } from "@/modules/money/types";
import { ReceiptField } from "./receipt/ReceiptField";
import { ReceiptViewer } from "./receipt/ReceiptViewer";
import { useReceiptUpload } from "./receipt/useReceiptUpload";
import { RupeeField } from "./RupeeField";

type Props = {
  /** The expense being edited, or undefined to add a new one. */
  expense?: ExpenseItem;
  events: { id: string; name: string }[];
  /** Names already used in "paid by". */
  payers: string[];
  /** Today, India time (from the server). */
  today: string;
  onSaved: (expense: ExpenseItem) => void;
  onDelete?: () => void;
  onClose: () => void;
};

const SHOWN_FIELDS = [
  "amount",
  "date",
  "category",
  "eventId",
  "paidBy",
  "mode",
  "note",
  "receiptFileId",
];

const label = "mb-2 block text-[11px] font-semibold tracking-wider text-ink-secondary uppercase";

/** The Add expense and Edit expense panel: one form for both. */
export function ExpenseDrawer({
  expense,
  events,
  payers,
  today,
  onSaved,
  onDelete,
  onClose,
}: Props) {
  const editing = !!expense;
  const [initial] = useState(() => (expense ? formFromExpense(expense) : emptyForm(today)));
  const [values, setValues] = useState<ExpenseFormValues>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string>();
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  const receipt = useReceiptUpload();
  const [removing, setRemoving] = useState(false);
  const [viewing, setViewing] = useState(false);
  const saved = expense?.receiptFileId
    ? {
        fileId: expense.receiptFileId,
        name: expense.receiptFileName,
        uploadedAt: expense.receiptUploadedAt,
      }
    : undefined;

  // The old photo was removed to make way for one that then failed. Saving now would delete the
  // old one and attach nothing, so Save waits until the failed one is retried or removed.
  const replacementFailed = removing && receipt.upload.status === "error";

  const dirty = !sameForm(values, initial) || removing || receipt.upload.status !== "idle";
  const guard = useDiscardGuard({ dirty, busy, onClose });

  // After a failed check, focus goes to the first field with a message.
  const focusFirst = useRef(false);
  useEffect(() => {
    if (!focusFirst.current) return;
    focusFirst.current = false;
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errors]);

  /** Any change clears that field's error. */
  function change(patch: Partial<ExpenseFormValues>) {
    setValues((v) => ({ ...v, ...patch }));
    setErrors((current) => {
      const rest = { ...current };
      for (const key of Object.keys(patch)) delete rest[key];
      return rest;
    });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    // A photo on its way is saved with the expense; "Remove photo" saves without it.
    if (busy || receipt.busy || replacementFailed) return;
    setBanner(undefined);
    const found = validateExpenseForm(values);
    if (Object.keys(found).length > 0) {
      focusFirst.current = true;
      return setErrors(found);
    }
    setErrors({});
    setBusy(true);
    const body = {
      ...toPayload(values, editing),
      ...(receipt.upload.status === "done"
        ? { receiptFileId: receipt.upload.fileId }
        : removing
          ? { receiptFileId: null }
          : {}),
    };
    const result = editing
      ? await patchJson<{ expense: ExpenseItem }>(`/api/expenses/${expense.id}`, body)
      : await postJson<{ expense: ExpenseItem }>("/api/expenses", body);
    setBusy(false);
    if (!result.ok) {
      if (result.error.code === "NOT_FOUND") {
        return setBanner("This expense no longer exists. Close this and refresh the list.");
      }
      if (result.error.fields?.receiptFileId) receipt.reject(result.error.fields.receiptFileId);
      if (result.error.fields) {
        focusFirst.current = true;
        // The server names the paise field `amountPaise`; the form calls it `amount`.
        const { amountPaise, ...rest } = result.error.fields;
        const mapped = amountPaise ? { ...rest, amount: amountPaise } : rest;
        setErrors(mapped);
        // A message for a field this form does not show would otherwise vanish.
        if (!Object.keys(mapped).some((k) => SHOWN_FIELDS.includes(k))) {
          setBanner(result.error.message);
        }
      } else setBanner(result.error.message);
      return;
    }
    receipt.keep();
    onSaved(result.data.expense);
  }

  return (
    <>
      <Drawer
        title={
          <>
            {editing ? "Edit" : "Add"} <em className="text-champagne-deep">expense</em>
          </>
        }
        onClose={guard.requestClose}
        footer={
          guard.confirming ? (
            <DiscardPrompt onKeep={guard.keepEditing} onDiscard={guard.discard} />
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              {editing && onDelete ? (
                <button
                  type="button"
                  onClick={onDelete}
                  disabled={busy}
                  className="-ml-2 flex h-11 items-center rounded-full px-2 text-[13px] font-medium whitespace-nowrap text-error transition-colors hover:underline disabled:pointer-events-none disabled:opacity-50"
                >
                  Delete expense
                </button>
              ) : (
                <span />
              )}
              <div className="ml-auto flex items-center gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={guard.requestClose}
                  disabled={busy}
                  className="flex h-11 items-center rounded-full border border-border px-5 text-[13px] font-medium text-ink transition-colors hover:bg-ivory disabled:opacity-50"
                >
                  Cancel
                </button>
                <Button
                  type="submit"
                  form="expense-form"
                  size="md"
                  className="h-11 px-6"
                  disabled={busy || receipt.busy || replacementFailed}
                >
                  {busy
                    ? "Saving…"
                    : receipt.busy
                      ? "Uploading photo…"
                      : editing
                        ? "Save changes"
                        : "Save expense"}
                </Button>
              </div>
            </div>
          )
        }
      >
        <form
          id="expense-form"
          ref={form}
          onSubmit={(e) => void submit(e)}
          noValidate
          className="flex flex-col gap-5"
        >
          {banner && <FormBanner>{banner}</FormBanner>}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <RupeeField
              id="amount"
              value={values.amount}
              error={errors.amount}
              onChange={(amount) => change({ amount })}
            />
            <DateField
              id="date"
              caps
              label="Date"
              value={values.date}
              today={today}
              onChange={(date) => change({ date })}
              error={errors.date}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              id="category"
              caps
              label="Category"
              placeholder="Select category"
              value={values.category}
              onChange={(e) => change({ category: e.target.value })}
              options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABELS[c] }))}
              error={errors.category}
            />
            <Select
              id="eventId"
              caps
              optional
              label="Event"
              placeholder="General (no event)"
              value={values.eventId}
              onChange={(e) => change({ eventId: e.target.value })}
              options={events.map((ev) => ({ value: ev.id, label: ev.name }))}
              error={errors.eventId}
            />
          </div>

          {/* Vendors arrive in Phase 6. Until then the field is shown empty and nothing is sent. */}
          <Select
            id="vendor"
            caps
            optional
            label="Vendor"
            placeholder="No vendors yet"
            value=""
            disabled
            onChange={() => {}}
            options={[]}
            hint="Add vendors on the Vendors page"
          />

          <div>
            <TextField
              id="paidBy"
              caps
              label="Paid by"
              placeholder="e.g. Radha's father, Krishna"
              autoComplete="off"
              maxLength={MAX_PAID_BY}
              list="paid-by-suggestions"
              value={values.paidBy}
              onChange={(e) => change({ paidBy: e.target.value })}
              error={errors.paidBy}
            />
            <datalist id="paid-by-suggestions">
              {payers.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </div>

          <fieldset
            aria-describedby={errors.mode ? "mode-error" : undefined}
            className="min-w-0 border-0 p-0"
          >
            <legend className={label}>Payment mode</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PAYMENT_MODES.map((m) => {
                const on = values.mode === m;
                return (
                  <label
                    key={m}
                    className={`flex h-10 cursor-pointer items-center justify-center rounded-full border text-[13px] font-medium whitespace-nowrap transition-colors focus-within:ring-[3px] focus-within:ring-plum/12 ${
                      on
                        ? "border-plum bg-lilac text-plum"
                        : "border-border bg-surface text-ink-body hover:bg-ivory"
                    }`}
                  >
                    <input
                      type="radio"
                      name="mode"
                      value={m}
                      checked={on}
                      onChange={() => change({ mode: m })}
                      className="sr-only"
                    />
                    {MODE_LABELS[m]}
                  </label>
                );
              })}
            </div>
            {errors.mode && (
              <p id="mode-error" className="mt-1.5 text-xs text-error">
                {errors.mode}
              </p>
            )}
          </fieldset>

          <TextArea
            id="note"
            caps
            optional
            label="Note"
            placeholder="What was this for?"
            rows={2}
            maxLength={MAX_NOTE}
            value={values.note}
            onChange={(e) => change({ note: e.target.value })}
            error={errors.note}
          />

          <ReceiptField
            saved={saved}
            removing={removing}
            upload={receipt.upload}
            onPick={(file) => void receipt.start(file)}
            onCancelUpload={receipt.cancel}
            onRetry={receipt.retry}
            onRemoveSaved={() => setRemoving(true)}
            onView={() => setViewing(true)}
          />
        </form>
      </Drawer>
      {viewing && saved && (
        <ReceiptViewer
          fileId={saved.fileId}
          label={`Receipt for ${CATEGORY_LABELS[expense!.category]} ${formatPaise(expense!.amountPaise)}`}
          onClose={() => setViewing(false)}
        />
      )}
    </>
  );
}
