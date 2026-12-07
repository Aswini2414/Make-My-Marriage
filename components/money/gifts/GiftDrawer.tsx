"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { FormBanner } from "@/components/form/FormBanner";
import { Select } from "@/components/form/Select";
import { TextArea } from "@/components/form/TextArea";
import { TextField } from "@/components/form/TextField";
import { DiscardPrompt } from "@/components/ui/DiscardPrompt";
import { Drawer } from "@/components/ui/Drawer";
import { useDiscardGuard } from "@/components/ui/useDiscardGuard";
import { patchJson, postJson } from "@/lib/api-client";
import {
  emptyGiftForm,
  formFromGift,
  GIFT_LIMITS,
  type GiftFormValues,
  type GiftType,
  sameGiftForm,
  toGiftPayload,
  validateGiftForm,
} from "@/modules/money/giftFormat";
import type { GiftItem } from "@/modules/money/types";
import { RupeeField } from "../RupeeField";
import { GuestPicker } from "./GuestPicker";

type Props = {
  /** The gift being edited, or undefined to add a new one. */
  gift?: GiftItem;
  events: { id: string; name: string }[];
  onSaved: (gift: GiftItem) => void;
  onDelete?: () => void;
  onClose: () => void;
};

const SHOWN_FIELDS = ["giver", "amount", "item", "eventId", "note", "returnGift"];

/** The names the server uses for the fields this form calls something else. */
const FROM_SERVER: Record<string, string> = {
  giverName: "giver",
  guestId: "giver",
  cashPaise: "amount",
  itemDescription: "item",
};

const label = "mb-2 block text-[11px] font-semibold tracking-wider text-ink-secondary uppercase";
const TYPES: { value: GiftType; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "item", label: "Item" },
];

/** The Add gift and Edit gift panel: one form for both. */
export function GiftDrawer({ gift, events, onSaved, onDelete, onClose }: Props) {
  const editing = !!gift;
  const [initial] = useState(() => (gift ? formFromGift(gift) : emptyGiftForm()));
  const [values, setValues] = useState<GiftFormValues>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string>();
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  const guard = useDiscardGuard({ dirty: !sameGiftForm(values, initial), busy, onClose });

  // After a failed check, focus goes to the first field with a message.
  const focusFirst = useRef(false);
  useEffect(() => {
    if (!focusFirst.current) return;
    focusFirst.current = false;
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errors]);

  /** Any change clears that field's error. */
  function change(patch: Partial<GiftFormValues>) {
    setValues((v) => ({ ...v, ...patch }));
    setErrors((current) => {
      const rest = { ...current };
      for (const key of Object.keys(patch)) delete rest[key];
      // The giver's box also shows guest-link problems; the type decides which amount box shows.
      if ("giver" in patch || "guestId" in patch) delete rest.giver;
      if ("type" in patch) {
        delete rest.amount;
        delete rest.item;
      }
      return rest;
    });
  }

  async function save(current: GiftFormValues) {
    if (busy) return;
    setBanner(undefined);
    const found = validateGiftForm(current);
    if (Object.keys(found).length > 0) {
      focusFirst.current = true;
      return setErrors(found);
    }
    setErrors({});
    setBusy(true);
    const body = toGiftPayload(current, gift);
    const result = gift
      ? await patchJson<{ gift: GiftItem }>(`/api/gifts/${gift.id}`, body)
      : await postJson<{ gift: GiftItem }>("/api/gifts", body);
    setBusy(false);
    if (!result.ok) {
      if (result.error.code === "NOT_FOUND") {
        return setBanner("This gift no longer exists. Close this and refresh the list.");
      }
      if (result.error.fields) {
        focusFirst.current = true;
        const mapped: Record<string, string> = {};
        for (const [key, message] of Object.entries(result.error.fields)) {
          mapped[FROM_SERVER[key] ?? key] ??= message;
        }
        setErrors(mapped);
        // A message for a field this form does not show would otherwise vanish.
        if (!Object.keys(mapped).some((k) => SHOWN_FIELDS.includes(k))) {
          setBanner(result.error.message);
        }
      } else setBanner(result.error.message);
      return;
    }
    onSaved(result.data.gift);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void save(values);
  }

  const pending = editing && values.returnOn && !values.handedOver && !!values.returnGift.trim();

  return (
    <Drawer
      title={
        <>
          {editing ? "Edit" : "Add"} <em className="text-champagne-deep">gift</em>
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
                Delete gift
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
                form="gift-form"
                size="md"
                className="h-11 px-6"
                disabled={busy}
              >
                {busy ? "Saving…" : editing ? "Save changes" : "Save gift"}
              </Button>
            </div>
          </div>
        )
      }
    >
      <form id="gift-form" ref={form} onSubmit={submit} noValidate className="flex flex-col gap-5">
        {banner && <FormBanner>{banner}</FormBanner>}

        <GuestPicker
          id="giver"
          label="Giver"
          value={values.giver}
          linked={!!values.guestId}
          error={errors.giver}
          hint="Pick a guest or type a name"
          onText={(giver) => change({ giver, guestId: "" })}
          onPick={(guest) => change({ giver: guest.name, guestId: guest.id })}
        />

        <fieldset className="min-w-0 border-0 p-0">
          <legend className={label}>Gift type</legend>
          <div className="inline-flex rounded-full border border-border bg-surface p-1">
            {TYPES.map((t) => {
              const on = values.type === t.value;
              return (
                <label
                  key={t.value}
                  className={`flex h-9 cursor-pointer items-center rounded-full px-5 text-[13px] font-medium transition-colors focus-within:ring-[3px] focus-within:ring-plum/12 ${
                    on ? "border border-border bg-lilac text-plum" : "text-ink-body hover:text-ink"
                  }`}
                >
                  <input
                    type="radio"
                    name="gift-type"
                    value={t.value}
                    checked={on}
                    onChange={() => change({ type: t.value })}
                    className="sr-only"
                  />
                  {t.label}
                </label>
              );
            })}
          </div>
        </fieldset>

        {values.type === "cash" ? (
          <RupeeField
            id="amount"
            label="Amount ₹"
            value={values.amount}
            error={errors.amount}
            onChange={(amount) => change({ amount })}
          />
        ) : (
          <TextField
            id="item"
            caps
            label="What was the gift?"
            placeholder="e.g. Silver lamp pair"
            autoComplete="off"
            maxLength={GIFT_LIMITS.item}
            value={values.item}
            onChange={(e) => change({ item: e.target.value })}
            error={errors.item}
          />
        )}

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

        <TextArea
          id="note"
          caps
          optional
          label="Note"
          placeholder="Add a note"
          rows={2}
          maxLength={GIFT_LIMITS.note}
          value={values.note}
          onChange={(e) => change({ note: e.target.value })}
          error={errors.note}
        />

        <section
          aria-labelledby="return-gift-title"
          className="flex flex-col gap-4 border-t border-border pt-5"
        >
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 id="return-gift-title" className="font-sans text-sm font-medium text-ink">
                Return gift
              </h3>
              <p id="return-gift-hint" className="text-xs text-ink-secondary">
                We gave a return gift
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={values.returnOn}
              aria-labelledby="return-gift-title"
              aria-describedby="return-gift-hint"
              onClick={() => change({ returnOn: !values.returnOn })}
              className={`relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:ring-[3px] focus-visible:ring-plum/25 focus-visible:outline-none ${
                values.returnOn ? "bg-plum" : "bg-border"
              }`}
            >
              <span
                aria-hidden="true"
                className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-surface shadow-sm transition-transform ${
                  values.returnOn ? "translate-x-5" : ""
                }`}
              />
            </button>
          </div>

          {values.returnOn && (
            <>
              <TextField
                id="returnGift"
                label="What was given back"
                placeholder="What was given back"
                autoComplete="off"
                maxLength={GIFT_LIMITS.item}
                value={values.returnGift}
                onChange={(e) => change({ returnGift: e.target.value })}
                error={errors.returnGift}
              />
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={values.handedOver}
                  onChange={(e) => change({ handedOver: e.target.checked })}
                  className="size-4 rounded border-border accent-plum"
                />
                Already handed over
              </label>
              {pending && (
                <div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      // Shown ticked at once, so a failed save leaves the form as it was sent.
                      change({ handedOver: true });
                      void save({ ...values, handedOver: true });
                    }}
                    className="flex h-10 items-center rounded-full border border-plum px-4 text-[13px] font-medium text-plum transition-colors hover:bg-lilac disabled:opacity-50"
                  >
                    Mark return gift as given
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </form>
    </Drawer>
  );
}
