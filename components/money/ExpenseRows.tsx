"use client";

import Link from "next/link";
import { AttachFileIcon } from "@/components/icons";
import { RowMenu } from "@/components/ui/RowMenu";
import { formatPaise } from "@/lib/money";
import { dateLabel, forLabel, hasAnyVendor } from "@/modules/money/format";
import { CATEGORY_LABELS, MODE_LABELS } from "@/modules/money/schema";
import type { ExpenseItem } from "@/modules/money/types";

type Props = {
  items: ExpenseItem[];
  onEdit: (item: ExpenseItem) => void;
  onDelete: (item: ExpenseItem) => void;
  onViewReceipt: (item: ExpenseItem) => void;
};

const chip = "inline-block rounded-full px-2.5 py-0.5 text-xs font-medium";
const categoryChip = `${chip} bg-lilac text-plum`;
/** The vendor paid: a link while the vendor exists, the saved name once it was deleted. */
function VendorCell({ item }: { item: ExpenseItem }) {
  if (item.vendorId && item.vendorName) {
    return (
      <Link href={`/vendors/${item.vendorId}`} className="text-ink hover:text-plum hover:underline">
        {item.vendorName}
      </Link>
    );
  }
  if (item.vendorName) return <>{item.vendorName}</>;
  return <span aria-label="No vendor">—</span>;
}

const modeChip =
  "inline-block rounded-full border border-border px-2.5 py-0.5 text-[11px] text-ink-body";

/** What a screen reader says for a row's menu: the category and the amount, not "expense 3". */
const rowName = (e: ExpenseItem) => `${CATEGORY_LABELS[e.category]} ${formatPaise(e.amountPaise)}`;

/** The paperclip that opens the photo, or a dash for an expense without one. */
function Receipt({ item, onView }: { item: ExpenseItem; onView: (item: ExpenseItem) => void }) {
  if (!item.hasReceipt) return <span aria-label="No receipt">—</span>;
  return (
    <button
      type="button"
      onClick={() => onView(item)}
      aria-label={`View receipt for ${rowName(item)}`}
      className="tap-area inline-flex size-9 items-center justify-center rounded-full text-ink-secondary transition-colors hover:text-plum"
    >
      <AttachFileIcon className="size-[18px]" />
    </button>
  );
}

/** The expense log as a table, from the lg breakpoint up. */
export function ExpenseTable({ items, onEdit, onDelete, onViewReceipt }: Props) {
  const vendors = hasAnyVendor(items);
  const head =
    "px-4 py-3.5 text-left text-[11px] font-medium tracking-[0.12em] text-ink-secondary uppercase";
  return (
    <div className="hidden overflow-x-auto lg:block">
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">Expenses, newest first</caption>
        <thead>
          <tr className="border-b border-border">
            <th scope="col" className={`${head} pl-5`}>
              Date
            </th>
            <th scope="col" className={head}>
              Category
            </th>
            <th scope="col" className={head}>
              For
            </th>
            {vendors && (
              <th scope="col" className={head}>
                Vendor
              </th>
            )}
            <th scope="col" className={head}>
              Paid by
            </th>
            <th scope="col" className={head}>
              Mode
            </th>
            <th scope="col" className={`${head} text-right`}>
              Amount
            </th>
            <th scope="col" className={`${head} text-center`}>
              Receipt
            </th>
            <th scope="col" className={`${head} text-right`}>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border text-[13px]">
          {items.map((e) => (
            <tr key={e.id} className="transition-colors hover:bg-ivory/70">
              <td className="py-3.5 pr-4 pl-5 whitespace-nowrap text-ink-body">
                {dateLabel(e.date)}
              </td>
              <td className="px-4 py-3.5">
                <span className={categoryChip}>{CATEGORY_LABELS[e.category]}</span>
              </td>
              <td className="max-w-56 px-4 py-3.5 [overflow-wrap:anywhere] text-ink">
                {forLabel(e)}
              </td>
              {vendors && (
                <td className="max-w-48 px-4 py-3.5 [overflow-wrap:anywhere] text-ink-body">
                  <VendorCell item={e} />
                </td>
              )}
              <td className="max-w-56 px-4 py-3.5 [overflow-wrap:anywhere] text-ink-body">
                {e.paidBy}
              </td>
              <td className="px-4 py-3.5">
                <span className={modeChip}>{MODE_LABELS[e.mode]}</span>
              </td>
              <td className="px-4 py-3.5 text-right font-medium whitespace-nowrap text-ink tabular-nums">
                {formatPaise(e.amountPaise)}
              </td>
              <td className="px-3 py-3.5 text-center text-ink-secondary">
                <Receipt item={e} onView={onViewReceipt} />
              </td>
              <td className="px-3 py-1 text-right">
                <div className="flex justify-end">
                  <RowMenu
                    name={rowName(e)}
                    focusKey={e.id}
                    onEdit={() => onEdit(e)}
                    onDelete={() => onDelete(e)}
                  />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The same rows as stacked cards, below the lg breakpoint. */
export function ExpenseCards({ items, onEdit, onDelete, onViewReceipt }: Props) {
  return (
    <ul className="divide-y divide-border lg:hidden">
      {items.map((e) => (
        <li key={e.id} className="flex items-start gap-2 px-4 py-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-3">
              <span className={categoryChip}>{CATEGORY_LABELS[e.category]}</span>
              <span className="text-[15px] font-medium text-ink tabular-nums">
                {formatPaise(e.amountPaise)}
              </span>
            </div>
            <p className="mt-2 text-[13px] [overflow-wrap:anywhere] text-ink">
              {forLabel(e)} <span className="text-ink-secondary">· {dateLabel(e.date)}</span>
            </p>
            <p className="mt-0.5 text-xs [overflow-wrap:anywhere] text-ink-body">
              Paid by {e.paidBy} <span className={`${modeChip} ml-1`}>{MODE_LABELS[e.mode]}</span>
            </p>
            {e.vendorName && (
              <p className="mt-0.5 text-xs [overflow-wrap:anywhere] text-ink-body">
                Vendor: <VendorCell item={e} />
              </p>
            )}
          </div>
          {e.hasReceipt && <Receipt item={e} onView={onViewReceipt} />}
          <RowMenu
            name={rowName(e)}
            focusKey={e.id}
            onEdit={() => onEdit(e)}
            onDelete={() => onDelete(e)}
          />
        </li>
      ))}
    </ul>
  );
}
