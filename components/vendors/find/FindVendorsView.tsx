"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/Button";
import { KeyboardArrowDownIcon, PlusBoldIcon, StorefrontIcon } from "@/components/icons";
import { SearchBox } from "@/components/money/SearchBox";
import {
  type DirectoryFilters,
  directoryFiltersFrom,
  directoryScope,
} from "@/modules/vendors/format";
import { mapsSearchUrl, MAX_CITY } from "@/modules/vendors/schema";
import type { SharedVendorItem } from "@/modules/vendors/types";
import { VendorDrawer } from "../VendorDrawer";
import { VendorsHeader } from "../VendorParts";
import { CATEGORY_OPTIONS, MapsSearchCard } from "./MapsSearchCard";
import { ReportDialog } from "./ReportDialog";
import { SharedVendorCard } from "./SharedVendorCard";
import { useSharedVendors } from "./useSharedVendors";

type Props = {
  /** The city most of this wedding's vendors are in, if any. */
  defaultCity: string;
  /** Cities with entries in the directory; none means the directory is empty. */
  directoryCities: string[];
  events: { id: string; name: string }[];
};

const filterInput =
  "h-12 w-full rounded-full border border-border bg-surface px-4 text-sm text-ink transition-colors placeholder:text-ink-secondary/70 focus:border-plum focus:ring-[3px] focus:ring-plum/12 focus:outline-none";

/** Find vendors: a Google Maps search, and the directory other couples have shared. */
export function FindVendorsView({ defaultCity, directoryCities, events }: Props) {
  // Filters the page wrote to the address bar win (Back from a vendor page). They are read here,
  // not on the server, because Back reuses the page as it was first rendered.
  const params = useSearchParams();
  const [start] = useState<DirectoryFilters>(
    () => directoryFiltersFrom(params) ?? { category: "", city: defaultCity, q: "" },
  );
  const [search, setSearch] = useState({ category: start.category, city: start.city });
  const [filters, setFilters] = useState<DirectoryFilters>(start);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<string>();
  const [reporting, setReporting] = useState<SharedVendorItem>();
  const [reported, setReported] = useState<Set<string>>(new Set());
  const list = useSharedVendors(filters);

  // Keep the directory filters in the address bar, so Back from a vendor page restores them.
  // The city is always written, even empty, so a cleared city stays cleared.
  useEffect(() => {
    const params = new URLSearchParams();
    if (filters.category) params.set("category", filters.category);
    params.set("city", filters.city.trim());
    if (filters.q.trim()) params.set("q", filters.q.trim());
    window.history.replaceState(null, "", `?${params}`);
  }, [filters]);

  // The search card leads: what is chosen there becomes the directory's filter too. The
  // directory's own filters change only the directory.
  function changeSearch(patch: { category?: string; city?: string }) {
    setSearch((s) => ({ ...s, ...patch }));
    setFilters((f) => ({ ...f, ...patch }));
  }

  const anyFilter = !!(filters.category || filters.city.trim() || filters.q.trim());
  const directoryEmpty = directoryCities.length === 0;

  return (
    <main className="flex flex-1 flex-col gap-6 px-4 py-6 sm:gap-8 sm:p-8">
      <VendorsHeader active="find">
        <Button data-focus-return="add" onClick={() => setAdding(true)}>
          <PlusBoldIcon className="size-3.5" />
          Add vendor
        </Button>
      </VendorsHeader>

      {notice && (
        <p role="status" className="-mt-2 text-xs text-ink-secondary">
          {notice}
        </p>
      )}

      <MapsSearchCard category={search.category} city={search.city} onChange={changeSearch} />

      <section aria-labelledby="shared-title" className="flex flex-col gap-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <h2
            id="shared-title"
            className="font-display text-[28px] leading-tight text-ink sm:text-[32px]"
          >
            Shared by <em className="text-champagne-deep">other couples</em>
          </h2>
          <div
            role="group"
            aria-label="Filter shared vendors"
            className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:w-[640px]"
          >
            <div className="relative">
              <label htmlFor="dir-category" className="sr-only">
                Category
              </label>
              <select
                id="dir-category"
                value={filters.category}
                onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}
                className={`${filterInput} cursor-pointer appearance-none pr-11 ${
                  filters.category ? "" : "text-ink-secondary/70"
                }`}
              >
                <option value="">All categories</option>
                {CATEGORY_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <KeyboardArrowDownIcon className="pointer-events-none absolute top-1/2 right-3.5 size-5 -translate-y-1/2 text-ink-secondary" />
            </div>
            <div>
              <label htmlFor="dir-city" className="sr-only">
                City
              </label>
              <input
                id="dir-city"
                list="dir-cities"
                placeholder="All cities"
                autoComplete="off"
                maxLength={MAX_CITY}
                value={filters.city}
                onChange={(e) => setFilters((f) => ({ ...f, city: e.target.value }))}
                className={filterInput}
              />
              <datalist id="dir-cities">
                {directoryCities.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div className="min-w-0">
              <SearchBox
                label="Search shared vendors by name"
                placeholder="Search by name"
                pill
                value={filters.q}
                onChange={(q) => setFilters((f) => ({ ...f, q }))}
              />
            </div>
          </div>
        </div>

        {list.status === "error" ? (
          <div
            role="alert"
            className="flex flex-col items-center gap-3 rounded-card border border-border bg-surface px-6 py-14 text-center shadow-card"
          >
            <h3 className="font-display text-2xl text-plum">
              We couldn&apos;t load shared <em className="text-champagne-deep">vendors</em>
            </h3>
            <p className="max-w-sm text-sm text-ink-body">{list.error}</p>
            <Button variant="outline" onClick={list.retry}>
              Try again
            </Button>
          </div>
        ) : list.status === "loading" && list.items.length === 0 ? (
          <div
            role="status"
            aria-label="Loading shared vendors"
            className="grid animate-pulse grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3 lg:gap-6"
          >
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-64 rounded-card border border-border bg-surface p-6">
                <div className="mb-4 h-6 w-2/3 rounded bg-lilac" />
                <div className="mb-2 h-4 w-1/3 rounded bg-lilac/70" />
                <div className="h-4 w-1/2 rounded bg-lilac/70" />
              </div>
            ))}
          </div>
        ) : list.items.length === 0 ? (
          <EmptyDirectory filters={filters} plain={!anyFilter || directoryEmpty} />
        ) : (
          <>
            <ul
              aria-busy={list.status === "loading"}
              className={`grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3 lg:gap-6 ${
                list.status === "loading" ? "pointer-events-none opacity-60" : ""
              }`}
            >
              {list.items.map((item) => (
                <li key={item.id} className="flex min-w-0">
                  <SharedVendorCard
                    item={item}
                    reported={reported.has(item.id)}
                    onReport={setReporting}
                  />
                </li>
              ))}
            </ul>
            {(list.nextCursor || list.moreError) && (
              <div className="flex flex-col items-center gap-2">
                {list.moreError && (
                  <p role="alert" className="text-xs text-error">
                    {list.moreError}
                  </p>
                )}
                <Button
                  variant="secondary"
                  disabled={list.loadingMore}
                  onClick={() => void list.loadMore()}
                >
                  {list.loadingMore ? "Loading…" : list.moreError ? "Try again" : "Load more"}
                </Button>
              </div>
            )}
          </>
        )}
      </section>

      {adding && (
        <VendorDrawer
          events={events}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            setNotice("Vendor added.");
            list.retry();
          }}
        />
      )}
      {reporting && (
        <ReportDialog
          entry={reporting}
          onClose={() => setReporting(undefined)}
          onReported={() => {
            setReported((r) => new Set(r).add(reporting.id));
            setReporting(undefined);
          }}
        />
      )}
    </main>
  );
}

/** Nothing shared yet: for these filters, or at all. */
function EmptyDirectory({ filters, plain }: { filters: DirectoryFilters; plain: boolean }) {
  return (
    <div className="flex flex-col items-center rounded-card border border-border bg-surface px-6 py-12 text-center shadow-card sm:py-14">
      <div className="mb-5 flex size-12 items-center justify-center rounded-full bg-lilac text-plum">
        <StorefrontIcon className="size-6" />
      </div>
      <h3 className="max-w-xl font-display text-[26px] leading-tight [overflow-wrap:anywhere] text-ink sm:text-[28px]">
        {plain ? "No shared vendors" : `No shared vendors ${directoryScope(filters)}`}{" "}
        <em className="text-champagne-deep">yet</em>
      </h3>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-secondary">
        Be the first: add a vendor and tick Share with other couples.
      </p>
      {filters.category && (
        <a
          href={mapsSearchUrl(filters.category, filters.city)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Search on Google Maps instead (opens in a new tab)"
          className="mt-5 text-sm font-medium text-plum underline underline-offset-4 hover:text-plum-hover"
        >
          Search on Google Maps instead
        </a>
      )}
    </div>
  );
}
