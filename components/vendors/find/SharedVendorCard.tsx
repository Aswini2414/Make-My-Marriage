"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CheckCircleIcon, NavWebsiteIcon, PhotoCameraIcon } from "@/components/icons";
import { postJson } from "@/lib/api-client";
import { linkKind, safeHttps, telHref } from "@/modules/vendors/format";
import { VENDOR_CATEGORY_LABELS } from "@/modules/vendors/schema";
import type { SharedVendorItem, VendorItem } from "@/modules/vendors/types";
import { StatusChip } from "../VendorParts";

export const ADD_LIMIT_MESSAGE =
  "You've added a lot of vendors just now. Wait a minute and try again.";

type Props = {
  item: SharedVendorItem;
  /** Opens the report dialog for this card. */
  onReport: (item: SharedVendorItem) => void;
  reported: boolean;
};

/**
 * One directory entry. Every field is plain text through React, links appear only when they are
 * https, and nothing about the wedding that shared it is shown (the API sends none).
 */
export function SharedVendorCard({ item, onReport, reported }: Props) {
  // Already in this wedding's list: the id is known when the API said so, or after adding here.
  const [added, setAdded] = useState<{ vendorId?: string; now: boolean } | undefined>(
    item.inMyList ? { vendorId: item.myVendorId, now: false } : undefined,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const openLink = useRef<HTMLAnchorElement>(null);
  const thanks = useRef<HTMLParagraphElement>(null);

  // The button just pressed is replaced (by "In your vendors", or by the thank-you line), so
  // keyboard and screen-reader focus moves to what took its place instead of the page top.
  useEffect(() => {
    if (added?.now) openLink.current?.focus();
  }, [added?.now]);
  useEffect(() => {
    if (reported) thanks.current?.focus();
  }, [reported]);

  async function add() {
    if (busy || added) return;
    setBusy(true);
    setError(undefined);
    const result = await postJson<{ vendor: VendorItem }>(`/api/shared-vendors/${item.id}/add`);
    setBusy(false);
    if (result.ok) return setAdded({ vendorId: result.data.vendor.id, now: true });
    if (result.error.code === "VENDOR_ALREADY_ADDED") return setAdded({ now: true });
    setError(result.error.code === "RATE_LIMITED" ? ADD_LIMIT_MESSAGE : result.error.message);
  }

  const tel = telHref(item.phone);
  const links = [item.websiteLink]
    .map(safeHttps)
    .filter((l): l is string => !!l)
    .map((href) => ({ href, kind: linkKind(href) }));
  // The id may only arrive with a later load (an add answered "already added" has none yet).
  const vendorId = added?.vendorId ?? item.myVendorId;
  const openHref = vendorId
    ? `/vendors/${vendorId}`
    : `/vendors?q=${encodeURIComponent(item.name)}`;

  return (
    <article
      className={`flex w-full min-w-0 flex-col justify-between rounded-card border bg-surface p-5 shadow-card transition-colors sm:p-6 ${
        added?.now ? "border-plum" : "border-border"
      }`}
    >
      <div className="min-w-0">
        <div className="mb-3 flex items-start justify-between gap-3">
          <h3 className="min-w-0 font-display text-2xl leading-tight [overflow-wrap:anywhere] text-ink">
            {item.name}
          </h3>
          <span className="mt-1 shrink-0 rounded-full bg-lilac px-2.5 py-0.5 text-[11px] font-medium tracking-[0.08em] text-plum">
            {VENDOR_CATEGORY_LABELS[item.category]}
          </span>
        </div>
        <p className="mb-1 text-[13px] [overflow-wrap:anywhere] text-ink-secondary">{item.city}</p>
        {item.phone &&
          (tel ? (
            <a
              href={tel}
              className="text-sm text-ink tabular-nums hover:text-plum hover:underline"
              aria-label={`Call ${item.name}, ${item.phone}`}
            >
              {item.phone}
            </a>
          ) : (
            <p className="text-sm text-ink tabular-nums">{item.phone}</p>
          ))}

        {links.length > 0 && (
          <div className="mt-3 flex items-center gap-1 text-ink-secondary">
            {links.map(({ href, kind }) => (
              <a
                key={href}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                title={kind === "instagram" ? "Instagram" : "Website"}
                className="tap-area inline-flex size-9 items-center justify-center rounded-full transition-colors hover:text-plum focus-visible:ring-[3px] focus-visible:ring-plum/12 focus-visible:outline-none"
              >
                {kind === "instagram" ? (
                  <PhotoCameraIcon className="size-[18px]" />
                ) : (
                  <NavWebsiteIcon className="size-[18px]" />
                )}
                <span className="sr-only">
                  {item.name} {kind === "instagram" ? "on Instagram" : "website"} (opens in a new
                  tab)
                </span>
              </a>
            ))}
          </div>
        )}

        {added && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-input bg-lilac px-3 py-2.5">
            <p className="flex flex-wrap items-center gap-2 text-[13px] text-ink" role="status">
              <CheckCircleIcon className="size-4 text-plum" />
              {added.now ? "Added to your vendors" : "In your vendors"}
              <StatusChip status="shortlisted" />
            </p>
            <Link
              ref={openLink}
              href={openHref}
              aria-label={`Open vendor ${item.name}`}
              className="text-[13px] font-medium text-plum underline underline-offset-4 hover:text-plum-hover"
            >
              Open vendor
            </Link>
          </div>
        )}

        <p className="mt-4 border-t border-border pt-3 text-[13px] text-ink-secondary italic">
          Shared by a couple on Make My Marriage
        </p>
      </div>

      <div className="mt-5">
        <div className="flex items-center justify-between gap-3">
          {added ? (
            <button
              type="button"
              disabled
              className="inline-flex h-10 items-center rounded-full border border-border bg-lilac px-4 text-[13px] font-medium text-plum"
            >
              In your vendors
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void add()}
              aria-label={`Add ${item.name} to my vendors`}
              className="inline-flex h-10 items-center rounded-full border border-border bg-surface px-4 text-[13px] font-medium text-ink transition-colors hover:border-plum focus-visible:ring-[3px] focus-visible:ring-plum/12 focus-visible:outline-none disabled:opacity-60"
            >
              {busy ? "Adding…" : "Add to my vendors"}
            </button>
          )}
          {reported ? (
            <p
              ref={thanks}
              tabIndex={-1}
              className="rounded text-[13px] text-ink-secondary focus:outline-none"
              role="status"
            >
              Reported. Thank you.
            </p>
          ) : (
            <button
              type="button"
              onClick={() => onReport(item)}
              aria-label={`Report ${item.name}`}
              className="tap-area rounded-full px-1 text-[13px] text-ink-secondary hover:text-ink hover:underline"
            >
              Report
            </button>
          )}
        </div>
        {error && (
          <p role="alert" className="mt-2 text-xs text-error">
            {error}
          </p>
        )}
      </div>
    </article>
  );
}
