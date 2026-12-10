"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useCallback, useState } from "react";
import { ButtonLink } from "@/components/Button";
import { ArrowBackIcon, ExternalLinkIcon } from "@/components/icons";
import { useFocusReturn } from "@/components/money/useFilteredList";
import { getJson } from "@/lib/api-client";
import { dateLabel } from "@/modules/money/format";
import { formatPaise } from "@/lib/money";
import { moneyState } from "@/modules/vendors/format";
import { parseHttpsUrl } from "@/modules/vendors/schema";
import type { VendorDetail } from "@/modules/vendors/types";
import { DeleteVendorModal } from "./DeleteVendorModal";
import { VendorDrawer } from "./VendorDrawer";
import { CategoryChip, StatusChip } from "./VendorParts";

type Props = {
  vendor: VendorDetail;
  events: { id: string; name: string }[];
};

const card = "rounded-card border border-border bg-surface p-5 shadow-card sm:p-6";
const cardTitle = "font-display text-2xl leading-tight text-ink";
const fieldLabel =
  "mb-1 block text-[11px] font-medium tracking-[0.12em] text-ink-secondary uppercase";
const linkClass = "text-ink underline underline-offset-4 hover:text-plum";
const outlined =
  "inline-flex h-10 items-center justify-center gap-2 rounded-full border border-border bg-surface px-5 text-[13px] font-medium whitespace-nowrap text-ink transition-colors hover:bg-ivory";

/** A link we saved is https and nothing else; this checks again before it becomes an anchor. */
const safeUrl = (link?: string) => (link ? (parseHttpsUrl(link)?.href ?? undefined) : undefined);

/** "maps.google.com/?q=..." without the scheme, cut at 60 characters. */
function shortLink(href: string) {
  const text = href.replace(/^https:\/\//, "").replace(/\/$/, "");
  return text.length > 60 ? `${text.slice(0, 59)}…` : text;
}

function External({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={`${linkClass} break-all`}>
      {children}
    </a>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className={fieldLabel}>{label}</dt>
      <dd className="text-[15px] [overflow-wrap:anywhere] text-ink">{children}</dd>
    </div>
  );
}

/** The vendor page: details on the left, quote, money, events and notes on the right. */
export function VendorDetailView({ vendor: initial, events }: Props) {
  const router = useRouter();
  const [vendor, setVendor] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState("");
  const returnToRef = useFocusReturn(editing || deleting);

  const reload = useCallback(async () => {
    const result = await getJson<{ vendor: VendorDetail }>(`/api/vendors/${initial.id}`);
    if (result.ok) setVendor(result.data.vendor);
  }, [initial.id]);

  const maps = safeUrl(vendor.mapsLink);
  const website = safeUrl(vendor.websiteLink);
  const money = moneyState(vendor.quotePaise, vendor.paidPaise);
  const phoneHref = vendor.phone ? `tel:${vendor.phone.replace(/[^\d+]/g, "")}` : undefined;

  return (
    <main className="flex flex-1 flex-col gap-6 px-4 py-6 sm:gap-8 sm:p-8">
      <div className="flex flex-col gap-4">
        <Link
          href="/vendors"
          className="inline-flex w-fit items-center gap-2 text-[13px] text-ink-secondary hover:text-ink"
        >
          <ArrowBackIcon className="size-[18px]" />
          All vendors
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
            <h1 className="text-4xl leading-tight [overflow-wrap:anywhere] text-plum sm:text-[42px]">
              {vendor.name}
            </h1>
            <StatusChip status={vendor.status} />
            <CategoryChip category={vendor.category} />
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <button
              type="button"
              data-focus-return="edit"
              onClick={() => {
                returnToRef.current = "edit";
                setEditing(true);
              }}
              className={outlined}
            >
              Edit
            </button>
            <button
              type="button"
              data-focus-return="delete"
              onClick={() => {
                returnToRef.current = "delete";
                setDeleting(true);
              }}
              className="flex h-10 items-center rounded-full px-2 text-[13px] font-medium text-error transition-colors hover:underline"
            >
              Delete
            </button>
          </div>
        </div>
        {(maps || website) && (
          <div className="flex flex-wrap items-center gap-3">
            {maps && (
              <a href={maps} target="_blank" rel="noopener noreferrer" className={outlined}>
                View on Google Maps
                <ExternalLinkIcon className="size-4" />
              </a>
            )}
            {website && (
              <a href={website} target="_blank" rel="noopener noreferrer" className={outlined}>
                Visit website
                <ExternalLinkIcon className="size-4" />
              </a>
            )}
          </div>
        )}
        {notice && (
          <p role="status" className="text-xs text-ink-secondary">
            {notice}
          </p>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start lg:gap-5">
        <section aria-labelledby="details-title" className={card}>
          <h2 id="details-title" className={`${cardTitle} mb-5`}>
            Details
          </h2>
          <dl className="flex flex-col gap-4">
            {vendor.contactPerson && <Row label="Contact person">{vendor.contactPerson}</Row>}
            {vendor.phone && phoneHref && (
              <Row label="Phone">
                <a href={phoneHref} className={linkClass}>
                  {vendor.phone}
                </a>
              </Row>
            )}
            {vendor.email && (
              <Row label="Email">
                <a href={`mailto:${vendor.email}`} className={linkClass}>
                  {vendor.email}
                </a>
              </Row>
            )}
            <Row label="City">{vendor.city}</Row>
            {website && (
              <Row label="Website">
                <External href={website}>{shortLink(website)}</External>
              </Row>
            )}
            {maps && (
              <Row label="Google Maps link">
                <External href={maps}>{shortLink(maps)}</External>
              </Row>
            )}
            <div className="border-t border-border pt-4">
              <Row label="Shared with other couples">
                {vendor.sharedWithCommunity ? "Yes" : "No"}
              </Row>
            </div>
          </dl>
        </section>

        <div className="flex flex-col gap-4 lg:gap-5">
          <section aria-labelledby="quote-title" className={card}>
            <h2 id="quote-title" className={`${cardTitle} mb-3`}>
              Quote
            </h2>
            {vendor.quotePaise ? (
              <>
                <p className="font-display text-[32px] leading-tight text-ink tabular-nums">
                  {formatPaise(vendor.quotePaise)}
                </p>
                {vendor.quoteNote && (
                  <p className="mt-2 text-sm [overflow-wrap:anywhere] text-ink-body">
                    {vendor.quoteNote}
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="text-sm text-ink-body">No quote recorded yet</p>
                <button
                  type="button"
                  data-focus-return="quote"
                  onClick={() => {
                    returnToRef.current = "quote";
                    setEditing(true);
                  }}
                  className={`${linkClass} mt-3 text-sm`}
                >
                  Add quote
                </button>
              </>
            )}
          </section>

          <section aria-labelledby="money-title" className={card}>
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 id="money-title" className={cardTitle}>
                Money
              </h2>
              <ButtonLink href={`/money?addExpense=1&vendorId=${vendor.id}`}>
                Add payment
              </ButtonLink>
            </div>
            {/* No quote and nothing paid: the design shows only "No payments yet". */}
            {(money.kind !== "none" || money.paidPaise > 0) && (
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
                <p className="text-ink">
                  Paid so far{" "}
                  <span className="font-medium tabular-nums">{formatPaise(money.paidPaise)}</span>
                </p>
                {money.kind !== "none" && (
                  <p className="text-ink-body">
                    Left to pay{" "}
                    <span className="font-medium text-ink tabular-nums">
                      {formatPaise(money.kind === "over" ? 0 : money.leftPaise)}
                    </span>
                  </p>
                )}
              </div>
            )}
            {money.kind !== "none" && (
              <div
                role="progressbar"
                aria-label="Paid of the quote"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={money.kind === "over" ? 100 : money.percent}
                className="mt-3 h-1.5 overflow-hidden rounded-full bg-lilac"
              >
                <div
                  className="h-full rounded-full bg-plum"
                  style={{ width: `${money.kind === "over" ? 100 : money.percent}%` }}
                />
              </div>
            )}
            {money.kind === "over" && (
              <p className="mt-2 text-[13px] text-ink-body">
                Paid {formatPaise(money.overPaise)} more than the quote
              </p>
            )}

            {vendor.expenses.length === 0 ? (
              <p
                className={[
                  "text-sm text-ink-secondary",
                  money.kind === "none" && money.paidPaise === 0 ? "" : "mt-5",
                ].join(" ")}
              >
                No payments yet
              </p>
            ) : (
              <>
                <ul className="mt-4 divide-y divide-border border-t border-border">
                  {vendor.expenses.map((e) => (
                    <li key={e.id} className="flex items-start justify-between gap-4 py-3.5">
                      <div className="min-w-0">
                        <p className="text-sm text-ink">
                          {dateLabel(e.date)}
                          {e.eventName && <> · {e.eventName}</>}
                        </p>
                        {(e.note || e.description) && (
                          <p className="mt-0.5 text-xs [overflow-wrap:anywhere] text-ink-secondary">
                            {e.note ?? e.description}
                          </p>
                        )}
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-medium text-ink tabular-nums">
                          {formatPaise(e.amountPaise)}
                        </p>
                        <Link
                          href={`/money?vendor=${vendor.id}&from=${e.date}&to=${e.date}`}
                          aria-label={`View ${formatPaise(e.amountPaise)} payment of ${dateLabel(e.date)} in Money`}
                          className="text-xs text-ink-secondary underline underline-offset-4 hover:text-plum"
                        >
                          View in Money
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
                {vendor.expenseCount > vendor.expenses.length && (
                  <p className="mt-3 text-xs text-ink-secondary">
                    Showing the latest {vendor.expenses.length} of {vendor.expenseCount} payments.
                  </p>
                )}
              </>
            )}
          </section>

          {vendor.eventNames.length > 0 && (
            <section aria-labelledby="events-title" className={card}>
              <h2 id="events-title" className={`${cardTitle} mb-3`}>
                Events served
              </h2>
              <ul className="flex flex-wrap gap-2">
                {vendor.eventNames.map((name, i) => (
                  <li
                    key={`${name}-${i}`}
                    className="rounded-full bg-lilac px-3.5 py-1.5 text-[13px] text-plum"
                  >
                    {name}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {vendor.notes && (
            <section aria-labelledby="notes-title" className={card}>
              <h2 id="notes-title" className={`${cardTitle} mb-3`}>
                Notes
              </h2>
              <p className="text-sm leading-relaxed [overflow-wrap:anywhere] whitespace-pre-wrap text-ink-body">
                {vendor.notes}
              </p>
            </section>
          )}
        </div>
      </div>

      {editing && (
        <VendorDrawer
          vendor={vendor}
          events={events}
          onClose={() => setEditing(false)}
          onSaved={(saved) => {
            // Shown at once from the saved vendor (a field cleared is absent from it, so it is
            // replaced, not merged); the payments list is this page's own. The reload then only
            // refreshes what the edit may have changed there, such as event names.
            setVendor((current) => ({
              ...saved,
              expenses: current.expenses,
              expenseCount: current.expenseCount,
            }));
            setNotice("Vendor updated.");
            setEditing(false);
            void reload();
          }}
          onDelete={() => {
            setEditing(false);
            returnToRef.current = "delete";
            setDeleting(true);
          }}
        />
      )}
      {deleting && (
        <DeleteVendorModal
          vendor={vendor}
          onClose={() => setDeleting(false)}
          onDeleted={() => router.push("/vendors")}
        />
      )}
    </main>
  );
}
