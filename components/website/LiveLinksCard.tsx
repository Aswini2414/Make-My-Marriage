"use client";

import { useEffect, useState } from "react";
import { Button, ButtonLink } from "@/components/Button";
import { FormBanner } from "@/components/form/FormBanner";
import { useToast } from "@/components/ui/Toast";
import { formatShortDate } from "@/lib/dates";
import { putJson } from "@/lib/api-client";
import { Card, Chip } from "./Card";
import type { LiveLink } from "./types";

export const GENERIC_LINK_MESSAGE =
  "Enter a YouTube link, for example https://www.youtube.com/live/…";

/** The API's specific reason for playlists, embeds, Shorts and channels; plain help for the rest. */
export function liveLinkMessage(apiMessage: string | undefined): string {
  if (apiMessage && /playlist|channel|embed and shorts/i.test(apiMessage)) return apiMessage;
  return GENERIC_LINK_MESSAGE;
}

type Props = {
  links: LiveLink[];
  onSaved: (updates: LiveLink[]) => void;
  onDirty: (dirty: boolean) => void;
};

/** One YouTube link field per event. Only the rows that were changed are sent. */
export function LiveLinksCard({ links, onSaved, onDirty }: Props) {
  const toast = useToast();
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string>();
  const [saving, setSaving] = useState(false);

  const value = (link: LiveLink) => values[link.eventId] ?? link.youtubeLink ?? "";
  const changedRows = links.filter((l) => value(l).trim() !== (l.youtubeLink ?? ""));
  const dirty = changedRows.length > 0;
  useEffect(() => onDirty(dirty), [dirty, onDirty]);

  async function save() {
    if (saving || !dirty) return;
    setSaving(true);
    setBanner(undefined);
    const results = await Promise.all(
      changedRows.map(async (link) => {
        const res = await putJson<{ liveLink: LiveLink }>(
          `/api/wedding/website/live-links/${link.eventId}`,
          { url: value(link).trim() || null },
        );
        return { link, res };
      }),
    );
    setSaving(false);
    const nextErrors: Record<string, string> = {};
    const saved: LiveLink[] = [];
    const nextValues = { ...values };
    for (const { link, res } of results) {
      if (res.ok) {
        saved.push({ ...link, ...res.data.liveLink });
        // Show the normalised link the server kept, so the row stops counting as changed.
        nextValues[link.eventId] = res.data.liveLink.youtubeLink ?? "";
      } else if (res.error.fields?.url) {
        nextErrors[link.eventId] = liveLinkMessage(res.error.fields.url);
      } else {
        setBanner(res.error.message);
      }
    }
    setValues(nextValues);
    setErrors(nextErrors);
    if (saved.length) {
      onSaved(saved);
      if (!Object.keys(nextErrors).length) toast("Live links saved");
    }
  }

  return (
    <Card id="live-links" title="Events and live stream">
      {links.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-secondary">Add your events first, then add live links.</p>
          <ButtonLink href="/events" variant="secondary" className="h-10 px-5">
            Go to Events
          </ButtonLink>
        </div>
      ) : (
        <>
          {banner && <FormBanner className="mb-4">{banner}</FormBanner>}
          <ul className="space-y-4">
            {links.map((link) => {
              const id = `link-${link.eventId}`;
              const error = errors[link.eventId];
              return (
                <li key={link.eventId} className="grid gap-2 sm:grid-cols-[10rem_1fr] sm:gap-4">
                  <div className="sm:pt-3">
                    <label htmlFor={id} className="block text-[13px] font-medium text-ink">
                      {link.name}
                    </label>
                    <p className="text-xs text-ink-secondary">{formatShortDate(link.date)}</p>
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                      <input
                        id={id}
                        type="url"
                        inputMode="url"
                        autoComplete="off"
                        placeholder="Paste a YouTube link, optional"
                        value={value(link)}
                        aria-invalid={!!error}
                        aria-describedby={error ? `${id}-error` : undefined}
                        onChange={(e) => {
                          setValues({ ...values, [link.eventId]: e.target.value });
                          if (error) setErrors({ ...errors, [link.eventId]: "" });
                        }}
                        className={`h-12 min-w-0 flex-1 basis-full rounded-input border bg-surface px-4 text-sm text-ink placeholder:text-ink-secondary/60 focus:ring-[3px] focus:outline-none sm:basis-0 ${
                          error
                            ? "border-error focus:border-error focus:ring-error/15"
                            : "border-border focus:border-plum focus:ring-plum/12"
                        }`}
                      />
                      {link.youtubeLink && <Chip>Live link set</Chip>}
                    </div>
                    {error && (
                      <p
                        id={`${id}-error`}
                        role="alert"
                        className="mt-2 rounded-input border border-error-border bg-error-bg px-3.5 py-2 text-[13px] text-error"
                      >
                        {error}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mt-5">
            <Button className="h-11 px-6" disabled={!dirty || saving} onClick={() => void save()}>
              {saving ? "Saving…" : "Save links"}
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}
