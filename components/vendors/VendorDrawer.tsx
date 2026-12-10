"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { FormBanner } from "@/components/form/FormBanner";
import { Select } from "@/components/form/Select";
import { TextArea } from "@/components/form/TextArea";
import { TextField } from "@/components/form/TextField";
import { RupeeField } from "@/components/money/RupeeField";
import { DiscardPrompt } from "@/components/ui/DiscardPrompt";
import { Drawer } from "@/components/ui/Drawer";
import { useDiscardGuard } from "@/components/ui/useDiscardGuard";
import { patchJson, postJson } from "@/lib/api-client";
import {
  emptyForm,
  FORM_FIELDS,
  formFromVendor,
  mapServerFields,
  sameForm,
  toPayload,
  validateVendorForm,
  type VendorFormValues,
} from "@/modules/vendors/format";
import {
  MAX_CITY,
  MAX_CONTACT,
  MAX_NAME,
  MAX_NOTES,
  MAX_QUOTE_NOTE,
  VENDOR_CATEGORIES,
  VENDOR_CATEGORY_LABELS,
  VENDOR_STATUS_LABELS,
  VENDOR_STATUSES,
} from "@/modules/vendors/schema";
import type { VendorItem } from "@/modules/vendors/types";

type Props = {
  /** The vendor being edited, or undefined to add a new one. */
  vendor?: VendorItem;
  events: { id: string; name: string }[];
  onSaved: (vendor: VendorItem) => void;
  onDelete?: () => void;
  onClose: () => void;
};

const label = "mb-2 block text-[11px] font-semibold tracking-wider text-ink-secondary uppercase";

const pill = (on: boolean) =>
  `flex min-h-10 cursor-pointer items-center justify-center rounded-full border px-4 text-[13px] font-medium whitespace-nowrap transition-colors focus-within:ring-[3px] focus-within:ring-plum/12 ${
    on ? "border-plum bg-lilac text-plum" : "border-border bg-surface text-ink-body hover:bg-ivory"
  }`;

/** The Add vendor and Edit vendor panel: one form for both. */
export function VendorDrawer({ vendor, events, onSaved, onDelete, onClose }: Props) {
  const editing = !!vendor;
  const [initial] = useState(() => (vendor ? formFromVendor(vendor) : emptyForm()));
  const [values, setValues] = useState<VendorFormValues>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string>();
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  const dirty = !sameForm(values, initial);
  const guard = useDiscardGuard({ dirty, busy, onClose });

  // After a failed check, focus goes to the first field with a message.
  const focusFirst = useRef(false);
  useEffect(() => {
    if (!focusFirst.current) return;
    focusFirst.current = false;
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errors]);

  /** Any change clears that field's error. */
  function change(patch: Partial<VendorFormValues>) {
    setValues((v) => ({ ...v, ...patch }));
    setErrors((current) => {
      const rest = { ...current };
      for (const key of Object.keys(patch))
        delete rest[key === "share" ? "sharedWithCommunity" : key];
      return rest;
    });
  }

  function toggleEvent(id: string) {
    change({
      eventIds: values.eventIds.includes(id)
        ? values.eventIds.filter((e) => e !== id)
        : [...values.eventIds, id],
    });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBanner(undefined);
    const found = validateVendorForm(values);
    if (Object.keys(found).length > 0) {
      focusFirst.current = true;
      return setErrors(found);
    }
    setErrors({});
    setBusy(true);
    const body = toPayload(values, editing);
    const result = editing
      ? await patchJson<{ vendor: VendorItem }>(`/api/vendors/${vendor.id}`, body)
      : await postJson<{ vendor: VendorItem }>("/api/vendors", body);
    setBusy(false);
    if (!result.ok) {
      if (result.error.code === "NOT_FOUND") {
        return setBanner("This vendor no longer exists. Close this and refresh the list.");
      }
      if (result.error.fields) {
        focusFirst.current = true;
        const mapped = mapServerFields(result.error.fields);
        setErrors(mapped);
        // A message for a field this form does not show would otherwise vanish.
        if (!Object.keys(mapped).some((k) => FORM_FIELDS.includes(k))) {
          setBanner(result.error.message);
        }
      } else setBanner(result.error.message);
      return;
    }
    onSaved(result.data.vendor);
  }

  return (
    <Drawer
      title={
        <>
          {editing ? "Edit" : "Add"} <em className="text-champagne-deep">vendor</em>
        </>
      }
      width="wide"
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
                Delete vendor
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
                form="vendor-form"
                size="md"
                className="h-11 px-6"
                disabled={busy}
              >
                {busy ? "Saving…" : editing ? "Save changes" : "Save vendor"}
              </Button>
            </div>
          </div>
        )
      }
    >
      <form
        id="vendor-form"
        ref={form}
        onSubmit={(e) => void submit(e)}
        noValidate
        className="flex flex-col gap-5"
      >
        {banner && <FormBanner>{banner}</FormBanner>}

        <TextField
          id="name"
          caps
          label="Name"
          placeholder="e.g. Pixel & Frame"
          autoComplete="off"
          maxLength={MAX_NAME}
          value={values.name}
          onChange={(e) => change({ name: e.target.value })}
          error={errors.name}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            id="category"
            caps
            label="Category"
            placeholder="Select category"
            value={values.category}
            onChange={(e) => change({ category: e.target.value })}
            options={VENDOR_CATEGORIES.map((c) => ({ value: c, label: VENDOR_CATEGORY_LABELS[c] }))}
            error={errors.category}
          />
          <TextField
            id="city"
            caps
            label="City"
            placeholder="e.g. Hyderabad"
            autoComplete="off"
            maxLength={MAX_CITY}
            value={values.city}
            onChange={(e) => change({ city: e.target.value })}
            error={errors.city}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField
            id="contactPerson"
            caps
            optional
            label="Contact person"
            placeholder="e.g. Arjun Rao"
            autoComplete="off"
            maxLength={MAX_CONTACT}
            value={values.contactPerson}
            onChange={(e) => change({ contactPerson: e.target.value })}
            error={errors.contactPerson}
          />
          <TextField
            id="phone"
            caps
            optional
            label="Phone"
            type="tel"
            inputMode="tel"
            placeholder="+91 98480 12345"
            autoComplete="off"
            value={values.phone}
            onChange={(e) => change({ phone: e.target.value })}
            error={errors.phone}
          />
        </div>

        <TextField
          id="email"
          caps
          optional
          label="Email"
          type="email"
          placeholder="hello@example.com"
          autoComplete="off"
          value={values.email}
          onChange={(e) => change({ email: e.target.value })}
          error={errors.email}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField
            id="mapsLink"
            caps
            optional
            label="Google Maps link"
            type="url"
            inputMode="url"
            placeholder="https://maps.google.com/…"
            autoComplete="off"
            hint="Starts with https://"
            value={values.mapsLink}
            onChange={(e) => change({ mapsLink: e.target.value })}
            error={errors.mapsLink}
          />
          <TextField
            id="websiteLink"
            caps
            optional
            label="Website or Instagram link"
            type="url"
            inputMode="url"
            placeholder="https://instagram.com/…"
            autoComplete="off"
            hint="Starts with https://"
            value={values.websiteLink}
            onChange={(e) => change({ websiteLink: e.target.value })}
            error={errors.websiteLink}
          />
        </div>

        <fieldset
          aria-describedby={errors.status ? "status-error" : undefined}
          className="min-w-0 border-0 p-0"
        >
          <legend className={label}>Status</legend>
          <div className="flex flex-wrap gap-2">
            {VENDOR_STATUSES.map((s) => (
              <label key={s} className={pill(values.status === s)}>
                <input
                  type="radio"
                  name="status"
                  value={s}
                  checked={values.status === s}
                  onChange={() => change({ status: s })}
                  className="sr-only"
                />
                {VENDOR_STATUS_LABELS[s]}
              </label>
            ))}
          </div>
          {errors.status && (
            <p id="status-error" className="mt-1.5 text-xs text-error">
              {errors.status}
            </p>
          )}
        </fieldset>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <RupeeField
            id="quote"
            label="Quote amount (₹)"
            value={values.quote}
            error={errors.quote}
            onChange={(quote) => change({ quote })}
          />
          <TextField
            id="quoteNote"
            caps
            optional
            label="What the quote covers"
            placeholder="e.g. 2 events, 600 guests"
            autoComplete="off"
            maxLength={MAX_QUOTE_NOTE}
            value={values.quoteNote}
            onChange={(e) => change({ quoteNote: e.target.value })}
            error={errors.quoteNote}
          />
        </div>

        {events.length > 0 && (
          <fieldset
            aria-describedby={errors.eventIds ? "eventIds-error" : undefined}
            className="min-w-0 border-0 p-0"
          >
            <legend className={label}>Events served</legend>
            <div className="flex flex-wrap gap-2">
              {events.map((ev) => {
                const on = values.eventIds.includes(ev.id);
                return (
                  <label key={ev.id} className={`${pill(on)} min-h-9 px-3.5 text-xs`}>
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => toggleEvent(ev.id)}
                      className="sr-only"
                    />
                    {ev.name}
                  </label>
                );
              })}
            </div>
            {errors.eventIds && (
              <p id="eventIds-error" className="mt-1.5 text-xs text-error">
                {errors.eventIds}
              </p>
            )}
          </fieldset>
        )}

        <TextArea
          id="notes"
          caps
          optional
          label="Notes"
          placeholder="Anything worth remembering"
          rows={3}
          maxLength={MAX_NOTES}
          value={values.notes}
          onChange={(e) => change({ notes: e.target.value })}
          error={errors.notes}
        />

        <div>
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              id="sharedWithCommunity"
              checked={values.share}
              onChange={(e) => change({ share: e.target.checked })}
              aria-invalid={errors.sharedWithCommunity ? true : undefined}
              aria-describedby="share-help"
              className="mt-0.5 size-5 shrink-0 cursor-pointer accent-plum"
            />
            <span className="text-sm font-medium text-ink">Share with other couples</span>
          </label>
          <p
            id="share-help"
            className={`mt-1.5 pl-8 text-[11px] ${errors.sharedWithCommunity ? "font-medium text-error" : "text-ink-secondary"}`}
          >
            {errors.sharedWithCommunity ??
              "Shares only the business name, category, city, phone and links. Your quote, notes and payments stay private."}
          </p>
          {errors.sharedWithCommunity && (
            <p className="mt-1 pl-8 text-[11px] text-ink-secondary">
              Shares only the business name, category, city, phone and links. Your quote, notes and
              payments stay private.
            </p>
          )}
        </div>
      </form>
    </Drawer>
  );
}
