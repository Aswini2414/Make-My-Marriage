import Link from "next/link";
import { formatDate } from "@/lib/dates";
import { Card } from "./Card";
import type { Couple } from "./types";

/** The names and date the site shows, read-only: they are edited in Settings. */
export function GuestsSeeCard({ couple }: { couple: Couple }) {
  return (
    <Card id="guests-see" title="What guests see">
      <dl className="divide-y divide-border text-sm">
        <div className="flex items-center justify-between gap-4 py-3">
          <dt className="text-ink-secondary">Names</dt>
          <dd className="min-w-0 text-right font-medium [overflow-wrap:anywhere] text-ink">
            {couple.brideName} &amp; {couple.groomName}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-4 py-3">
          <dt className="text-ink-secondary">Date</dt>
          <dd className="min-w-0 text-right font-medium [overflow-wrap:anywhere] text-ink">
            {formatDate(couple.weddingDate)}
          </dd>
        </div>
      </dl>
      <p className="mt-3 text-xs text-ink-secondary">
        Change these in{" "}
        <Link href="/settings" className="font-medium text-plum underline underline-offset-2">
          Settings
        </Link>
        .
      </p>
    </Card>
  );
}
