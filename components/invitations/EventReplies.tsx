import Link from "next/link";
import { repliesBar } from "@/modules/invitations/format";
import type { InvitationSummary } from "@/modules/invitations/summary";

const head = "pb-2.5 text-[11px] font-medium text-ink-secondary";

/** "Replies by event": a table from 1024px, stacked cards below. Each event links to its guests. */
export function EventReplies({ events }: { events: InvitationSummary["events"] }) {
  if (events.length === 0) return null;
  return (
    <section className="space-y-4 rounded-card border border-border bg-surface p-4 sm:p-5">
      <h2 className="font-sans text-xs font-semibold tracking-wider text-ink uppercase">
        Replies by event
      </h2>

      <table className="hidden w-full text-left text-xs lg:table">
        <thead>
          <tr className="border-b border-border">
            <th className={head}>Event</th>
            <th className={head}>Invited</th>
            <th className={head}>Attending (people)</th>
            <th className={head}>Declined</th>
            <th className={head}>No reply</th>
            <th className={`${head} w-48`}>Progress</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {events.map((e) => (
            <tr key={e.id}>
              <td className="py-3 font-medium text-ink">
                <Link href={`/guests?event=${e.id}`} className="hover:text-plum hover:underline">
                  {e.name}
                </Link>
              </td>
              <td className="py-3">{e.invited}</td>
              <td className="py-3 font-medium text-ink">{e.headcount}</td>
              <td className="py-3 text-ink-secondary">{e.declined}</td>
              <td className="py-3 text-ink-secondary">{e.notReplied}</td>
              <td className="py-3">
                <Bar value={repliesBar(e)} label={e.name} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <ul className="space-y-3 lg:hidden">
        {events.map((e) => (
          <li key={e.id} className="rounded-input border border-border p-3.5">
            <Link
              href={`/guests?event=${e.id}`}
              className="text-sm font-medium text-ink hover:underline"
            >
              {e.name}
            </Link>
            <dl className="mt-2 grid grid-cols-4 gap-2 text-center text-[11px] text-ink-secondary">
              <Cell label="Invited" value={e.invited} />
              <Cell label="People" value={e.headcount} strong />
              <Cell label="Declined" value={e.declined} />
              <Cell label="No reply" value={e.notReplied} />
            </dl>
            <div className="mt-3">
              <Bar value={repliesBar(e)} label={e.name} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Cell({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div>
      <dd className={`text-sm ${strong ? "font-medium text-ink" : ""}`}>{value}</dd>
      <dt>{label}</dt>
    </div>
  );
}

function Bar({ value, label }: { value: number; label: string }) {
  return (
    <div
      role="progressbar"
      aria-label={`Replies for ${label}`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      className="h-1.5 w-full overflow-hidden rounded-full bg-lilac"
    >
      <div className="h-1.5 rounded-full bg-plum" style={{ width: `${value}%` }} />
    </div>
  );
}
