"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { DateField } from "@/components/form/DateField";
import { FormBanner } from "@/components/form/FormBanner";
import { describe, FieldFrame, inputClass } from "@/components/form/Field";
import { Select } from "@/components/form/Select";
import { TextArea } from "@/components/form/TextArea";
import { TextField } from "@/components/form/TextField";
import { CloudUploadOutlineIcon } from "@/components/icons";
import { DiscardPrompt } from "@/components/ui/DiscardPrompt";
import { Drawer } from "@/components/ui/Drawer";
import { useDiscardGuard } from "@/components/ui/useDiscardGuard";
import { patchJson, postJson } from "@/lib/api-client";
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

const SHOWN_FIELDS = ["amount", "date", "category", "eventId", "paidBy", "mode", "note"];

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

  const guard = useDiscardGuard({ dirty: !sameForm(values, initial), busy, onClose });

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
    if (busy) return;
    setBanner(undefined);
    const found = validateExpenseForm(values);
    if (Object.keys(found).length > 0) {
      focusFirst.current = true;
      return setErrors(found);
    }
    setErrors({});
    setBusy(true);
    const body = toPayload(values, editing);
    const result = editing
      ? await patchJson<{ expense: ExpenseItem }>(`/api/expenses/${expense.id}`, body)
      : await postJson<{ expense: ExpenseItem }>("/api/expenses", body);
    setBusy(false);
    if (!result.ok) {
      if (result.error.code === "NOT_FOUND") {
        return setBanner("This expense no longer exists. Close this and refresh the list.");
      }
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
    onSaved(result.data.expense);
  }

  return (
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
          <div className="flex items-center justify-between gap-3">
            {editing && onDelete ? (
              <button
                type="button"
                onClick={onDelete}
                disabled={busy}
                className="-ml-2 flex h-11 items-center rounded-full px-2 text-[13px] font-medium text-error transition-colors hover:underline disabled:pointer-events-none disabled:opacity-50"
              >
                Delete expense
              </button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2 sm:gap-3">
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
                disabled={busy}
              >
                {busy ? "Saving…" : editing ? "Save changes" : "Save expense"}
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
          <FieldFrame id="amount" caps label="Amount" error={errors.amount}>
            <div className="relative">
              <input
                id="amount"
                name="amount"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0"
                value={values.amount}
                onChange={(e) => change({ amount: e.target.value })}
                {...describe("amount", errors.amount)}
                className={`${inputClass(!!errors.amount)} pl-8 tabular-nums`}
              />
              {/* The rupee sign sits in the input's left padding. */}
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm ${
                  errors.amount ? "text-error" : "text-ink-secondary"
                }`}
              >
                ₹
              </span>
            </div>
          </FieldFrame>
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

        <div>
          <span className={label}>Receipt photo</span>
          <div
            aria-disabled="true"
            className="flex flex-col items-center gap-0.5 rounded-input border border-dashed border-mauve bg-ivory/60 p-5 text-center opacity-70"
          >
            <CloudUploadOutlineIcon className="mb-1 size-6 text-ink-secondary" />
            <span className="text-[13px] font-medium text-ink">Add a photo of the receipt</span>
            <span className="text-xs text-ink-secondary">Receipts arrive in the next update</span>
          </div>
        </div>
      </form>
    </Drawer>
  );
}
