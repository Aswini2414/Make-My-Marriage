"use client";

import { useState } from "react";
import { Button } from "@/components/Button";
import { DateField } from "@/components/form/DateField";
import { CalendarOutlineIcon } from "@/components/icons";
import { patchJson } from "@/lib/api-client";
import { formatDate } from "@/lib/dates";

type Props = {
  cutoff: string | null;
  weddingDate: string;
  today: string;
  /** Called with the new date (or null when cleared) after the server accepted it. */
  onSaved: (cutoff: string | null) => void;
};

/** The RSVP cut-off, with Change opening a small date field. Also editable in /settings. */
export function CutoffCard({ cutoff, weddingDate, today, onSaved }: Props) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(cutoff ?? "");
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const passed = !!cutoff && cutoff < today;

  async function save() {
    if (saving) return;
    setSaving(true);
    setError(undefined);
    const res = await patchJson("/api/wedding", { rsvpCutoffDate: value || null });
    setSaving(false);
    if (!res.ok) return setError(res.error.fields?.rsvpCutoffDate ?? res.error.message);
    setEditing(false);
    onSaved(value || null);
  }

  return (
    <section
      id="cutoff-card"
      tabIndex={-1}
      className="rounded-card border border-border bg-surface p-4 focus:outline-2 focus:outline-offset-2 focus:outline-plum"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2">
            <span className="text-xs font-semibold text-ink">RSVP cut-off</span>
            {cutoff ? (
              <span className="font-display text-xs text-plum italic">{formatDate(cutoff)}</span>
            ) : (
              <span className="text-xs text-ink-secondary">Not set</span>
            )}
            {!editing && (
              <button
                type="button"
                onClick={() => {
                  setValue(cutoff ?? "");
                  setError(undefined);
                  setEditing(true);
                }}
                className="min-h-11 px-1 text-[11px] font-medium text-plum hover:underline"
              >
                Change
              </button>
            )}
          </div>
          <p className="mt-0.5 text-[11px] text-ink-secondary">
            {passed
              ? "Replies are closed. Change the date to let guests answer, and to send more emails."
              : cutoff
                ? "Guests can change their answers until this date."
                : "Guests can answer at any time."}
          </p>
        </div>
        <CalendarOutlineIcon className="shrink-0 text-base text-ink-secondary" />
      </div>

      {editing && (
        <div className="mt-3 max-w-xs space-y-3">
          <DateField
            id="invitations-cutoff"
            label="Replies close after"
            value={value}
            today={today}
            max={weddingDate}
            onChange={setValue}
            error={error}
            hint="Leave empty to let guests answer at any time."
          />
          <div className="flex items-center gap-2">
            <Button size="md" onClick={save} disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </Button>
            <Button variant="secondary" onClick={() => setEditing(false)} disabled={saving}>
              Cancel
            </Button>
            {value && (
              <button
                type="button"
                onClick={() => setValue("")}
                className="min-h-11 px-2 text-xs text-ink-secondary hover:text-plum"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
