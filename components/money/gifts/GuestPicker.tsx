"use client";

import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { describe, FieldFrame, inputClass } from "@/components/form/Field";
import { getJson } from "@/lib/api-client";
import { MAX_GIVER } from "@/modules/money/schema";

export type GuestChoice = { id: string; name: string };

type Props = {
  id: string;
  label: string;
  /** What is in the box: a guest's name or one typed by hand. */
  value: string;
  /** Whether the text belongs to a picked guest. */
  linked: boolean;
  error?: string;
  hint: string;
  /** The text changed by typing: any link to a guest is dropped. */
  onText: (text: string) => void;
  /** A guest was chosen from the list. */
  onPick: (guest: GuestChoice) => void;
};

const SETTLE_MS = 250;
const LIMIT = 8;

type GuestRow = { id: string; name: string; household?: string; relation?: string };

/**
 * The Giver field: type to search the guest list, pick a guest or keep any typed name. A
 * combobox with a listbox below it (arrow keys, Enter, Escape).
 */
export function GuestPicker({ id, label, value, linked, error, hint, onText, onPick }: Props) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<GuestRow[]>([]);
  const [asked, setAsked] = useState(false);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(-1);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  const listId = `${id}-listbox`;

  useEffect(() => () => clearTimeout(timer.current), []);

  function search(text: string) {
    clearTimeout(timer.current);
    const trimmed = text.trim();
    const mine = ++latest.current;
    if (!trimmed) {
      setRows([]);
      setAsked(false);
      setOpen(false);
      return;
    }
    timer.current = setTimeout(async () => {
      const result = await getJson<{ items: GuestRow[] }>(
        `/api/guests?${new URLSearchParams({ q: trimmed, limit: String(LIMIT) })}`,
      );
      if (mine !== latest.current) return;
      setAsked(true);
      setFailed(!result.ok);
      setRows(result.ok ? result.data.items : []);
      setActive(-1);
      setOpen(true);
    }, SETTLE_MS);
  }

  function pick(row: GuestRow) {
    latest.current++;
    clearTimeout(timer.current);
    onPick({ id: row.id, name: row.name });
    setOpen(false);
    setActive(-1);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape" && open) {
      // Closes the list only; the panel stays open.
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      return;
    }
    if (!open || rows.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i + 1) % rows.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i <= 0 ? rows.length - 1 : i - 1));
    } else if (e.key === "Enter" && active >= 0) {
      e.preventDefault();
      pick(rows[active]!);
    }
  }

  const showList = open && asked;
  return (
    <div
      ref={box}
      onBlur={(e) => {
        if (!box.current?.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <FieldFrame
        id={id}
        caps
        label={label}
        error={error}
        hint={linked ? "From the guest list" : hint}
      >
        <div className="relative">
          <input
            id={id}
            name={id}
            role="combobox"
            aria-expanded={showList}
            aria-controls={showList ? listId : undefined}
            aria-autocomplete="list"
            aria-activedescendant={showList && active >= 0 ? `${id}-opt-${active}` : undefined}
            autoComplete="off"
            maxLength={MAX_GIVER}
            placeholder="Pick a guest or type a name"
            value={value}
            onChange={(e) => {
              onText(e.target.value);
              search(e.target.value);
            }}
            onKeyDown={onKeyDown}
            {...describe(id, error, hint)}
            className={inputClass(!!error)}
          />
          {showList && (
            <div className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-input border border-border bg-surface shadow-md">
              <ul
                id={listId}
                role="listbox"
                aria-label="Guests"
                className="max-h-56 overflow-y-auto"
              >
                {rows.map((row, i) => (
                  <li
                    key={row.id}
                    id={`${id}-opt-${i}`}
                    role="option"
                    aria-selected={i === active}
                    // Keeps focus in the box, so a click picks before the list closes.
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => pick(row)}
                    className={`flex cursor-pointer items-baseline justify-between gap-3 px-4 py-2.5 text-sm ${
                      i === active ? "bg-lilac text-plum" : "text-ink hover:bg-ivory"
                    }`}
                  >
                    <span className="min-w-0 [overflow-wrap:anywhere]">{row.name}</span>
                    {(row.household || row.relation) && (
                      <span className="shrink-0 text-xs text-ink-secondary">
                        {row.household ?? row.relation}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              {rows.length === 0 && (
                <p role="status" className="px-4 py-3 text-xs text-ink-secondary">
                  {failed
                    ? "We couldn't search the guest list. You can still type a name."
                    : "No guest found. We'll use the name you typed."}
                </p>
              )}
            </div>
          )}
        </div>
      </FieldFrame>
    </div>
  );
}
