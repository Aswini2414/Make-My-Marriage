"use client";

import {
  SearchIcon,
  CopyOutlineIcon,
  RefreshOutlineIcon,
  SendOutlineIcon,
} from "@/components/icons";
import { RowMenu, type MenuItem } from "@/components/ui/RowMenu";
import {
  invitationChip,
  repliesText,
  TAB_LABELS,
  TABS,
  type Tab,
} from "@/modules/invitations/format";
import type { GuestItem } from "@/modules/guests/types";

type Props = {
  tab: Tab;
  /** The search box's own text, which updates as you type. */
  query: string;
  items: GuestItem[];
  total: number;
  page: number;
  pageSize: number;
  hasPrev: boolean;
  hasNext: boolean;
  loading: boolean;
  error?: string;
  /** True when no filter narrows the list, for the empty message. */
  unfiltered: boolean;
  onTab: (tab: Tab) => void;
  onQuery: (query: string) => void;
  /** After a failed load: asks for the current tab and search again. */
  onRetry: () => void;
  onPrev: () => void;
  onNext: () => void;
  onCopy: (guest: GuestItem) => void;
  onSendAgain: (guest: GuestItem) => void;
  onRegenerate: (guest: GuestItem) => void;
};

const chipClass = {
  sent: "bg-lilac text-plum font-medium",
  not_sent: "border border-border bg-ivory text-ink-secondary",
  no_email: "border border-error-border bg-error-bg text-error",
} as const;

function Chip({ guest }: { guest: GuestItem }) {
  const chip = invitationChip(guest);
  return (
    <span
      title={chip.title}
      className={`inline-block rounded-full px-2 py-0.5 text-[11px] ${chipClass[chip.tone]}`}
    >
      {chip.label}
    </span>
  );
}

/** The guest status list: tabs, search, a table from 1024px (cards below) and Next / Previous. */
export function GuestStatus(props: Props) {
  const { tab, query, items, total, page, pageSize, hasPrev, hasNext, loading, error } = props;
  const first = (page - 1) * pageSize + 1;

  const menuFor = (g: GuestItem): MenuItem[] => [
    {
      label: "Copy invitation link",
      icon: <CopyOutlineIcon className="text-base text-ink-secondary" />,
      onSelect: () => props.onCopy(g),
    },
    ...(g.email
      ? [
          {
            label: "Send again",
            icon: <SendOutlineIcon className="text-base text-ink-secondary" />,
            onSelect: () => props.onSendAgain(g),
          },
        ]
      : []),
    {
      label: "Regenerate link",
      icon: <RefreshOutlineIcon className="text-base text-ink-secondary" />,
      onSelect: () => props.onRegenerate(g),
    },
  ];

  return (
    <section
      id="guest-status"
      className="space-y-4 rounded-card border border-border bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Guest status"
          className="flex w-full flex-wrap items-center gap-1 rounded-full border border-border bg-ivory p-1 sm:w-auto"
        >
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={t === tab}
              onClick={() => props.onTab(t)}
              className={`min-h-11 flex-1 rounded-full px-3 py-1 text-xs transition-colors sm:min-h-9 sm:flex-none ${
                t === tab
                  ? "bg-plum font-semibold text-surface"
                  : "font-medium text-ink-secondary hover:text-ink"
              }`}
            >
              {TAB_LABELS[t]}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-secondary" />
          <input
            type="search"
            aria-label="Search guests"
            placeholder="Search guests…"
            autoComplete="off"
            maxLength={100}
            value={query}
            onChange={(e) => props.onQuery(e.target.value)}
            className="h-11 w-full rounded-full border border-border bg-ivory pr-3 pl-9 text-xs text-ink placeholder:text-ink-secondary focus:border-plum focus:ring-[3px] focus:ring-plum/12 focus:outline-none sm:h-9"
          />
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-input border border-error-border bg-error-bg p-3 text-xs text-error"
        >
          {error}{" "}
          <button type="button" onClick={props.onRetry} className="font-medium underline">
            Try again
          </button>
        </p>
      )}

      {items.length === 0 && error ? null : items.length === 0 && !loading ? (
        <p className="py-8 text-center text-xs text-ink-secondary">
          {props.unfiltered ? "No guests yet." : "No guests match this view."}
        </p>
      ) : (
        <>
          <table
            className={`hidden w-full text-left text-xs lg:table ${loading ? "opacity-60" : ""}`}
          >
            <thead>
              <tr className="border-b border-border text-[11px] text-ink-secondary">
                <th className="pb-2.5 font-medium">Guest</th>
                <th className="pb-2.5 font-medium">Email</th>
                <th className="pb-2.5 font-medium">Invitation</th>
                <th className="pb-2.5 font-medium">Reminders</th>
                <th className="pb-2.5 font-medium">Replies</th>
                <th className="w-12 pb-2.5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((g) => (
                <tr key={g.id}>
                  <td className="py-2 font-semibold text-ink">{g.name}</td>
                  <td className="max-w-[16rem] truncate py-2 text-ink-secondary">
                    {g.email ?? "—"}
                  </td>
                  <td className="py-2">
                    <Chip guest={g} />
                  </td>
                  <td className="py-2 text-ink-secondary">{g.reminderCount}</td>
                  <td
                    className={`py-2 ${g.rsvp.replied > 0 ? "font-medium text-ink" : "text-ink-secondary"}`}
                  >
                    {repliesText(g.rsvp, !!g.lastInviteSentAt)}
                  </td>
                  <td className="py-1 text-right">
                    <div className="flex justify-end">
                      <RowMenu name={g.name} items={menuFor(g)} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <ul className={`space-y-2 lg:hidden ${loading ? "opacity-60" : ""}`}>
            {items.map((g) => (
              <li
                key={g.id}
                className="flex items-start justify-between gap-2 rounded-input border border-border p-3.5"
              >
                <div className="min-w-0 space-y-1">
                  <div className="font-semibold break-words text-ink">{g.name}</div>
                  <div className="truncate text-xs text-ink-secondary">{g.email ?? "No email"}</div>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] text-ink-secondary">
                    <Chip guest={g} />
                    <span>{repliesText(g.rsvp, !!g.lastInviteSentAt)}</span>
                    {g.reminderCount > 0 && (
                      <span>
                        {g.reminderCount} {g.reminderCount === 1 ? "reminder" : "reminders"}
                      </span>
                    )}
                  </div>
                </div>
                <RowMenu name={g.name} items={menuFor(g)} />
              </li>
            ))}
          </ul>
        </>
      )}

      {total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 text-xs text-ink-secondary">
          <span aria-live="polite">
            Showing {first}–{first + items.length - 1} of {total}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={props.onPrev}
              disabled={!hasPrev || loading}
              className="min-h-11 rounded-full border border-border px-4 font-medium text-ink transition-colors hover:border-plum disabled:pointer-events-none disabled:opacity-50 sm:min-h-9"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={props.onNext}
              disabled={!hasNext || loading}
              className="min-h-11 rounded-full border border-border px-4 font-medium text-ink transition-colors hover:border-plum disabled:pointer-events-none disabled:opacity-50 sm:min-h-9"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
