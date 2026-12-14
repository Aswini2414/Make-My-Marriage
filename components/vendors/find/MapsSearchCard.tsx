"use client";

import { Select } from "@/components/form/Select";
import { TextField } from "@/components/form/TextField";
import { ExternalLinkIcon } from "@/components/icons";
import {
  mapsSearchUrl,
  MAX_CITY,
  VENDOR_CATEGORIES,
  VENDOR_CATEGORY_LABELS,
} from "@/modules/vendors/schema";

export const CATEGORY_OPTIONS = VENDOR_CATEGORIES.map((c) => ({
  value: c,
  label: VENDOR_CATEGORY_LABELS[c],
}));

const button =
  "inline-flex h-12 w-full items-center justify-center gap-2 rounded-full border border-plum bg-plum px-6 text-sm font-medium whitespace-nowrap text-ivory transition-colors";

/**
 * "Search on Google Maps": a plain link to a Maps search, opened in a new tab. No Google account,
 * key or request: the address is built here with the shared helper.
 */
export function MapsSearchButton({ category, city }: { category: string; city: string }) {
  const label = (
    <>
      Search on Google Maps
      <ExternalLinkIcon className="size-4" />
    </>
  );
  if (!category) {
    return (
      <button type="button" disabled className={`${button} cursor-not-allowed opacity-50`}>
        {label}
      </button>
    );
  }
  return (
    <a
      href={mapsSearchUrl(category, city)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Search on Google Maps (opens in a new tab)"
      className={`${button} hover:bg-plum-hover focus-visible:ring-[3px] focus-visible:ring-plum/25 focus-visible:outline-none`}
    >
      {label}
    </a>
  );
}

type Props = {
  category: string;
  city: string;
  onChange: (patch: { category?: string; city?: string }) => void;
};

/** The card at the top of Find vendors. */
export function MapsSearchCard({ category, city, onChange }: Props) {
  return (
    <section
      aria-labelledby="maps-search-title"
      className="rounded-card border border-border bg-surface p-5 shadow-card sm:p-8"
    >
      <h2 id="maps-search-title" className="mb-5 font-display text-2xl text-ink">
        Search for a <em className="text-champagne-deep">vendor</em>
      </h2>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-start">
        <div className="md:col-span-4">
          <Select
            id="maps-category"
            caps
            label="Category"
            placeholder="Select category"
            value={category}
            options={CATEGORY_OPTIONS}
            onChange={(e) => onChange({ category: e.target.value })}
          />
        </div>
        <div className="md:col-span-4">
          <TextField
            id="maps-city"
            caps
            optional
            label="City"
            placeholder="e.g. Hyderabad"
            autoComplete="off"
            maxLength={MAX_CITY}
            value={city}
            hint="Optional, but it narrows the search."
            onChange={(e) => onChange({ city: e.target.value })}
          />
        </div>
        <div className="md:col-span-4 md:pt-[26px]">
          <MapsSearchButton category={category} city={city} />
        </div>
      </div>
      <p className="mt-3 text-[13px] text-ink-secondary">
        Opens Google Maps in a new tab. Copy the vendor&rsquo;s Maps link back here when you add
        them.
      </p>
    </section>
  );
}
