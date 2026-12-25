"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/Button";
import { FormBanner } from "@/components/form/FormBanner";
import { useToast } from "@/components/ui/Toast";
import { patchJson } from "@/lib/api-client";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  THEME_LIST,
  type ThemeCategory,
  type ThemeLook,
} from "@/modules/website/themes";
import type { Theme } from "@/modules/weddings/schema";
import { Card } from "./Card";
import type { Couple, Website } from "./types";

/** The couple's initials in the theme's heading font, as the tile and the preview show them. */
export function headingStyle(look: ThemeLook, size?: string) {
  return {
    fontFamily: look.headingFont,
    fontStyle: look.headingStyle,
    color: look.palette.text,
    fontSize: size,
  };
}

export const initials = (couple: Couple) =>
  `${couple.brideName.trim().charAt(0).toUpperCase()} & ${couple.groomName.trim().charAt(0).toUpperCase()}`;

type Props = {
  website: Website;
  couple: Couple;
  /** The tile chosen on the page, saved or not. */
  value: Theme;
  onPick: (theme: Theme) => void;
  onSaved: (website: Website) => void;
};

/** The theme tiles, a radio group; the choice shows in the preview at once. */
export function LookCard({ website, couple, value, onPick, onSaved }: Props) {
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const group = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState<ThemeCategory | "all">("all");
  const changed = value !== website.theme;
  // The chosen theme stays in the list even when the chip would hide it.
  const shown = THEME_LIST.filter(
    ({ id, look }) => filter === "all" || look.category === filter || id === value,
  );

  async function save() {
    if (saving) return;
    setSaving(true);
    setError(undefined);
    const res = await patchJson<{ website: Website }>("/api/wedding/website", { theme: value });
    setSaving(false);
    if (!res.ok) return setError(res.error.fields?.theme ?? res.error.message);
    onSaved(res.data.website);
    toast("Theme saved");
  }

  return (
    <Card id="look" title="Look">
      <div role="group" aria-label="Filter themes" className="mb-4 flex flex-wrap gap-2">
        {(["all", ...CATEGORIES] as const).map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={filter === c}
            onClick={() => setFilter(c)}
            className={`h-9 rounded-full border px-4 text-sm ${
              filter === c
                ? "border-plum bg-plum text-ivory"
                : "border-border bg-surface text-ink hover:border-mauve"
            }`}
          >
            {c === "all" ? "All" : CATEGORY_LABELS[c]}
          </button>
        ))}
      </div>
      <div
        ref={group}
        role="radiogroup"
        aria-label="Theme"
        className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3"
      >
        {shown.map(({ id, look }) => {
          const selected = id === value;
          return (
            <label
              key={id}
              className={`block cursor-pointer rounded-card p-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-plum has-[:focus-visible]:ring-offset-2 ${
                selected
                  ? "border-2 border-plum bg-lilac/40"
                  : "border border-border bg-surface hover:border-mauve"
              }`}
            >
              <input
                type="radio"
                name="theme"
                value={id}
                checked={selected}
                onChange={() => onPick(id)}
                className="sr-only"
              />
              <span
                aria-hidden="true"
                className="mb-2.5 flex h-20 items-center justify-center rounded-input border"
                style={{ background: look.palette.page, borderColor: look.palette.soft }}
              >
                <span className="flex flex-col items-center gap-1.5">
                  <span style={headingStyle(look, "22px")}>{initials(couple)}</span>
                  <span className="flex gap-1">
                    {[look.palette.accent, look.palette.secondary, look.palette.soft].map((c) => (
                      <span key={c} className="size-2 rounded-full" style={{ background: c }} />
                    ))}
                  </span>
                </span>
              </span>
              <span className="block text-[13px] font-medium text-ink">{look.label}</span>
              <span className="block text-xs text-ink-secondary">
                {CATEGORY_LABELS[look.category]}
              </span>
            </label>
          );
        })}
      </div>
      {error && <FormBanner className="mb-4">{error}</FormBanner>}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button className="h-11 px-6" disabled={!changed || saving} onClick={() => void save()}>
          {saving ? "Saving…" : "Save theme"}
        </Button>
        {!changed && (
          <p className="text-sm text-ink-secondary">This is your current theme, saved.</p>
        )}
      </div>
    </Card>
  );
}
