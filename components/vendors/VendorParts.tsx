import Link from "next/link";
import type { ReactNode } from "react";
import { formatPaise } from "@/lib/money";
import {
  VENDOR_CATEGORY_LABELS,
  VENDOR_STATUS_LABELS,
  type VendorCategory,
  type VendorStatus,
} from "@/modules/vendors/schema";
import type { StatusCounts, VendorSummary } from "@/modules/vendors/types";
import { StatCard, StatGrid } from "@/components/money/StatCard";

const chip = "inline-block rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap";

/** Booked is lilac, Rejected is quiet grey, the rest are outlined. */
export function StatusChip({ status }: { status: VendorStatus }) {
  const style =
    status === "booked"
      ? "bg-lilac text-plum"
      : status === "rejected"
        ? "text-ink-secondary"
        : "border border-border text-ink-body";
  return <span className={`${chip} ${style}`}>{VENDOR_STATUS_LABELS[status]}</span>;
}

/** The category in an outlined pill, as in the design. */
export function CategoryChip({ category }: { category: VendorCategory }) {
  return (
    <span className="inline-block rounded-full border border-border px-2.5 py-0.5 text-xs whitespace-nowrap text-ink-body">
      {VENDOR_CATEGORY_LABELS[category]}
    </span>
  );
}

/** "Shared": this wedding has put the vendor in the community directory. */
export function SharedChip() {
  return (
    <span className="inline-block rounded-full bg-lilac px-2 py-0.5 text-[10px] font-medium tracking-wide text-plum">
      Shared
    </span>
  );
}

/** The four numbers above the list. They count the whole wedding, not the filters. */
export function VendorSummaryCards({ summary }: { summary: VendorSummary }) {
  return (
    <StatGrid>
      <StatCard label="Vendors">{summary.vendorCount}</StatCard>
      <StatCard label="Booked">{summary.bookedCount}</StatCard>
      <StatCard label="Quotes received">{formatPaise(summary.totalQuotesPaise)}</StatCard>
      <StatCard label="Paid so far">{formatPaise(summary.totalPaidPaise)}</StatCard>
    </StatGrid>
  );
}

const STATUS_ORDER: VendorStatus[] = ["shortlisted", "contacted", "booked", "rejected"];

/** All (12), Shortlisted (3)...: filters the list; the counts follow the other filters. */
export function StatusChips({
  counts,
  active,
  onChange,
}: {
  counts: StatusCounts;
  active?: VendorStatus;
  onChange: (status: VendorStatus | undefined) => void;
}) {
  const total = STATUS_ORDER.reduce((sum, s) => sum + counts[s], 0);
  const pill = (on: boolean) =>
    `flex h-9 items-center rounded-full border px-4 text-[13px] font-medium whitespace-nowrap transition-colors focus-visible:ring-[3px] focus-visible:ring-plum/12 ${
      on
        ? "border-plum bg-plum text-ivory"
        : "border-border bg-surface text-ink-body hover:bg-ivory"
    }`;
  return (
    <div role="group" aria-label="Filter by status" className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        aria-pressed={!active}
        onClick={() => onChange(undefined)}
        className={pill(!active)}
      >
        All ({total})
      </button>
      {STATUS_ORDER.map((s) => (
        <button
          key={s}
          type="button"
          aria-pressed={active === s}
          onClick={() => onChange(active === s ? undefined : s)}
          className={pill(active === s)}
        >
          {VENDOR_STATUS_LABELS[s]} ({counts[s]})
        </button>
      ))}
    </div>
  );
}

/** "Your *vendors*", the subtitle, the My vendors / Find vendors switch and the page's actions. */
export function VendorsHeader({
  active,
  children,
}: {
  active: "mine" | "find";
  children?: ReactNode;
}) {
  const tab = (on: boolean) =>
    `flex h-9 items-center rounded-full px-5 text-[13px] font-medium transition-colors ${
      on ? "border border-border bg-lilac text-plum" : "text-ink-body hover:text-ink"
    }`;
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-4xl leading-tight text-plum sm:text-[42px]">
          Your <em className="text-champagne-deep">vendors</em>
        </h1>
        <p className="mt-2 text-sm text-ink-secondary">
          Everyone you are talking to for the wedding.
        </p>
        <nav
          aria-label="Vendor sections"
          className="mt-5 inline-flex items-center rounded-full border border-border bg-surface p-1"
        >
          <Link
            href="/vendors"
            aria-current={active === "mine" ? "page" : undefined}
            className={tab(active === "mine")}
          >
            My vendors
          </Link>
          <Link
            href="/vendors/find"
            aria-current={active === "find" ? "page" : undefined}
            className={tab(active === "find")}
          >
            Find vendors
          </Link>
        </nav>
      </div>
      {children && (
        <div className="flex flex-wrap items-center gap-2 pt-1 sm:gap-3">{children}</div>
      )}
    </div>
  );
}
