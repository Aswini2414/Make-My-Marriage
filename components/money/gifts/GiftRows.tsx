"use client";

import { formatPaise } from "@/lib/money";
import {
  giftEvent,
  giftLabel,
  giftRowName,
  type ReturnState,
  returnState,
} from "@/modules/money/giftFormat";
import type { GiftItem } from "@/modules/money/types";

type Props = {
  items: GiftItem[];
  onEdit: (item: GiftItem) => void;
};

const pill = "inline-block rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap";
const guestChip = "inline-block rounded-full bg-lilac px-2.5 py-0.5 text-xs text-plum";

/** "Given" (outlined) or "Pending" (lilac); nothing when no return gift is planned. */
function ReturnPill({ state }: { state: ReturnState }) {
  if (state === "none") return null;
  return state === "done" ? (
    <span className={`${pill} border border-plum text-plum`}>Given</span>
  ) : (
    <span className={`${pill} bg-lilac text-plum`}>Pending</span>
  );
}

const edit =
  "flex min-h-11 items-center px-2 text-[13px] font-medium text-plum hover:underline focus-visible:underline";

/** The gift log as a table, from the lg breakpoint up. */
export function GiftTable({ items, onEdit }: Props) {
  const head =
    "px-4 py-3.5 text-left text-[11px] font-medium tracking-[0.12em] text-ink-secondary uppercase";
  return (
    <div className="hidden overflow-x-auto lg:block">
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">Gifts, newest first</caption>
        <thead>
          <tr className="border-b border-border">
            <th scope="col" className={`${head} pl-5`}>
              Giver
            </th>
            <th scope="col" className={head}>
              Gift
            </th>
            <th scope="col" className={head}>
              Event
            </th>
            <th scope="col" className={head}>
              Return gift
            </th>
            <th scope="col" className={head}>
              Note
            </th>
            <th scope="col" className={`${head} text-right`}>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border text-[13px]">
          {items.map((g) => (
            <tr key={g.id} className="transition-colors hover:bg-ivory/70">
              <td className="max-w-64 py-3.5 pr-4 pl-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium [overflow-wrap:anywhere] text-ink">
                    {g.giverName}
                  </span>
                  {g.guestId && <span className={guestChip}>From guest list</span>}
                </div>
              </td>
              <td className="max-w-56 px-4 py-3.5 font-medium [overflow-wrap:anywhere] text-ink tabular-nums">
                {giftLabel(g)}
              </td>
              <td className="max-w-48 px-4 py-3.5 [overflow-wrap:anywhere] text-ink-body">
                {giftEvent(g)}
              </td>
              <td className="px-4 py-3.5">
                <ReturnPill state={returnState(g)} />
              </td>
              <td className="max-w-64 px-4 py-3.5 text-xs [overflow-wrap:anywhere] text-ink-secondary">
                {g.note ? (
                  <span className="line-clamp-2" title={g.note}>
                    {g.note}
                  </span>
                ) : null}
              </td>
              <td className="px-3 py-1 text-right">
                <button
                  type="button"
                  data-focus-return={g.id}
                  aria-label={`Edit gift from ${giftRowName(g)}`}
                  onClick={() => onEdit(g)}
                  className={edit}
                >
                  Edit
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The same rows as stacked cards, below the lg breakpoint. */
export function GiftCards({ items, onEdit }: Props) {
  return (
    <ul className="divide-y divide-border lg:hidden">
      {items.map((g) => (
        <li key={g.id} className="flex items-start gap-2 px-4 py-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-3">
              <span className="text-[15px] font-medium [overflow-wrap:anywhere] text-ink">
                {g.giverName}
              </span>
              <span className="text-[15px] font-medium text-ink tabular-nums">
                {g.cashPaise ? formatPaise(g.cashPaise) : ""}
              </span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {g.guestId && <span className={guestChip}>From guest list</span>}
              <ReturnPill state={returnState(g)} />
            </div>
            {g.itemDescription && (
              <p className="mt-2 text-[13px] [overflow-wrap:anywhere] text-ink">
                {g.itemDescription}
              </p>
            )}
            <p className="mt-1 text-xs [overflow-wrap:anywhere] text-ink-body">{giftEvent(g)}</p>
            {g.note && (
              <p className="mt-0.5 text-xs [overflow-wrap:anywhere] text-ink-secondary">{g.note}</p>
            )}
          </div>
          <button
            type="button"
            data-focus-return={g.id}
            aria-label={`Edit gift from ${giftRowName(g)}`}
            onClick={() => onEdit(g)}
            className={edit}
          >
            Edit
          </button>
        </li>
      ))}
    </ul>
  );
}
