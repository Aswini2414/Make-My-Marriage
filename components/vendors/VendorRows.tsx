"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MouseEvent } from "react";
import { ArrowForwardIcon } from "@/components/icons";
import { RowMenu } from "@/components/ui/RowMenu";
import { eventChips } from "@/modules/guests/format";
import { paidOrNull, rowName, rupeesOrNull } from "@/modules/vendors/format";
import type { VendorItem } from "@/modules/vendors/types";
import { CategoryChip, SharedChip, StatusChip } from "./VendorParts";

type Props = {
  items: VendorItem[];
  onEdit: (item: VendorItem) => void;
  onDelete: (item: VendorItem) => void;
};

const dash = <span aria-label="None">—</span>;

/** "Haldi, Mehendi +1": the first two events and how many more. */
function Events({ names }: { names: string[] }) {
  if (names.length === 0) return dash;
  const { shown, more } = eventChips(names, 2);
  return (
    <span className="[overflow-wrap:anywhere]">
      {shown.join(", ")}
      {more > 0 && <span className="text-ink-secondary"> +{more}</span>}
    </span>
  );
}

function Contact({ v }: { v: VendorItem }) {
  if (!v.contactPerson && !v.phone) return dash;
  return (
    <div className="min-w-0">
      {v.contactPerson && <p className="[overflow-wrap:anywhere] text-ink">{v.contactPerson}</p>}
      {v.phone && <p className="text-xs whitespace-nowrap text-ink-secondary">{v.phone}</p>}
    </div>
  );
}

const Amount = ({ text }: { text: string | null }) =>
  text ? <span className="font-medium whitespace-nowrap text-ink tabular-nums">{text}</span> : dash;

/** The vendors as a table, from the lg breakpoint up. A click anywhere on a row opens the vendor. */
export function VendorTable({ items, onEdit, onDelete }: Props) {
  const router = useRouter();
  const head =
    "px-4 py-3.5 text-left text-[11px] font-medium tracking-[0.12em] text-ink-secondary uppercase";
  // Links, buttons and the row menu keep their own clicks.
  const open = (e: MouseEvent, id: string) => {
    if ((e.target as HTMLElement).closest("a,button,[role=menu]")) return;
    router.push(`/vendors/${id}`);
  };
  return (
    <div className="hidden overflow-x-auto lg:block">
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">Vendors, by name</caption>
        <thead>
          <tr className="border-b border-border">
            <th scope="col" className={`${head} pl-5`}>
              Name
            </th>
            <th scope="col" className={head}>
              Category
            </th>
            <th scope="col" className={head}>
              City
            </th>
            <th scope="col" className={head}>
              Contact
            </th>
            <th scope="col" className={head}>
              Status
            </th>
            <th scope="col" className={`${head} text-right`}>
              Quote
            </th>
            <th scope="col" className={`${head} text-right`}>
              Paid so far
            </th>
            <th scope="col" className={head}>
              Events served
            </th>
            <th scope="col" className={`${head} text-right`}>
              <span className="sr-only">Open</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border text-[13px]">
          {items.map((v) => (
            <tr
              key={v.id}
              onClick={(e) => open(e, v.id)}
              className="cursor-pointer transition-colors hover:bg-ivory/70"
            >
              <td className="max-w-60 py-3.5 pr-4 pl-5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Link
                    href={`/vendors/${v.id}`}
                    className="font-medium [overflow-wrap:anywhere] text-ink hover:text-plum hover:underline"
                  >
                    {v.name}
                  </Link>
                  {v.sharedWithCommunity && <SharedChip />}
                </div>
              </td>
              <td className="px-4 py-3.5">
                <CategoryChip category={v.category} />
              </td>
              <td className="px-4 py-3.5 text-ink-body">{v.city}</td>
              <td className="max-w-48 px-4 py-3.5">
                <Contact v={v} />
              </td>
              <td className="px-4 py-3.5">
                <StatusChip status={v.status} />
              </td>
              <td className="px-4 py-3.5 text-right text-ink-secondary">
                <Amount text={rupeesOrNull(v.quotePaise)} />
              </td>
              <td className="px-4 py-3.5 text-right text-ink-secondary">
                <Amount text={paidOrNull(v.paidPaise)} />
              </td>
              <td className="max-w-48 px-4 py-3.5 text-ink-body">
                <Events names={v.eventNames} />
              </td>
              <td className="px-3 py-1 text-right">
                <div className="flex items-center justify-end gap-1">
                  <RowMenu
                    name={rowName(v)}
                    focusKey={v.id}
                    onEdit={() => onEdit(v)}
                    onDelete={() => onDelete(v)}
                  />
                  <Link
                    href={`/vendors/${v.id}`}
                    aria-label={`Open ${v.name}`}
                    className="flex size-9 items-center justify-center rounded-full text-ink-secondary transition-colors hover:text-plum"
                  >
                    <ArrowForwardIcon className="size-[18px]" />
                  </Link>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The same vendors as stacked cards, below the lg breakpoint. */
export function VendorCards({ items, onEdit, onDelete }: Props) {
  return (
    <ul className="divide-y divide-border lg:hidden">
      {items.map((v) => (
        <li key={v.id} className="flex items-start gap-1 px-4 py-4">
          <Link href={`/vendors/${v.id}`} className="min-w-0 flex-1" aria-label={`Open ${v.name}`}>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-[15px] font-medium [overflow-wrap:anywhere] text-ink">
                {v.name}
              </span>
              {v.sharedWithCommunity && <SharedChip />}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <CategoryChip category={v.category} />
              <StatusChip status={v.status} />
            </div>
            <p className="mt-2 text-xs text-ink-body">
              {v.city}
              {v.contactPerson && <> · {v.contactPerson}</>}
              {v.phone && <span className="whitespace-nowrap"> · {v.phone}</span>}
            </p>
            <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
              <div>
                <dt className="text-ink-secondary">Quote</dt>
                <dd>
                  <Amount text={rupeesOrNull(v.quotePaise)} />
                </dd>
              </div>
              <div>
                <dt className="text-ink-secondary">Paid so far</dt>
                <dd>
                  <Amount text={paidOrNull(v.paidPaise)} />
                </dd>
              </div>
            </dl>
            {v.eventNames.length > 0 && (
              <p className="mt-2 text-xs text-ink-body">
                <Events names={v.eventNames} />
              </p>
            )}
          </Link>
          <RowMenu
            name={rowName(v)}
            focusKey={v.id}
            onEdit={() => onEdit(v)}
            onDelete={() => onDelete(v)}
          />
        </li>
      ))}
    </ul>
  );
}
