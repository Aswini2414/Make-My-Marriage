"use client";

import { type Ref, useEffect, useState } from "react";
import { WarningIcon } from "@/components/icons";
import { getJson } from "@/lib/api-client";
import { couldNotSend, failureText } from "@/modules/invitations/format";

export type Failed = { id: string; name: string; email?: string; reason: string };

/**
 * Names, addresses and reasons of a send's failed guests, from the server (never logged). Read
 * again whenever `version` changes (the failed count, or the send finishing).
 */
export function useFailedGuests(sendId: string, count: number, version: string): Failed[] {
  const [guests, setGuests] = useState<Failed[]>([]);
  useEffect(() => {
    if (count === 0) return;
    let live = true;
    const timer = setTimeout(async () => {
      const res = await getJson<{ failedGuests: Failed[] }>(`/api/invitations/sends/${sendId}`);
      if (live && res.ok) setGuests(res.data.failedGuests);
    }, 400);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [sendId, count, version]);
  return count === 0 ? [] : guests;
}

/** The muted error box: "2 emails could not be sent", then one line per guest. */
export function FailedList({
  count,
  guests,
  ref,
}: {
  count: number;
  guests: Failed[];
  ref?: Ref<HTMLDivElement>;
}) {
  return (
    <div
      ref={ref}
      tabIndex={-1}
      className="space-y-2.5 rounded-card border border-error-border bg-error-bg p-4 focus:outline-2 focus:outline-plum"
    >
      <div className="flex items-center gap-1.5 text-xs font-semibold text-error">
        <WarningIcon className="text-base" />
        {couldNotSend(count)}
      </div>
      <ul className="max-h-40 list-disc space-y-1.5 overflow-y-auto pl-5 text-[11px] text-ink-body">
        {guests.map((g) => (
          <li key={g.id} className="break-words">
            <strong className="font-semibold text-ink">{g.name}</strong>
            {g.email ? ` (${g.email})` : ""} · {failureText(g.reason)}
          </li>
        ))}
      </ul>
    </div>
  );
}
