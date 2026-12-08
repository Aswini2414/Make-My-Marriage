import Link from "next/link";
import { formatDateWithDay, formatDayMonth } from "@/lib/dates";
import { formatPaise } from "@/lib/money";
import { taskProgress } from "@/modules/dashboard/format";
import type { Dashboard } from "@/modules/dashboard/types";

const cardLabel = "text-[10px] font-semibold tracking-widest uppercase";
const card =
  "flex flex-col justify-between rounded-card border border-border bg-surface p-5 shadow-2xs";

function countdown(days: number) {
  const n = Math.abs(days);
  if (days === 0) return { number: "0", label: "It’s today!" };
  const unit = n === 1 ? "day" : "days";
  return { number: String(n), label: days > 0 ? `${unit} to go` : `${unit} ago` };
}

/** A card for a module that has no numbers yet: a dash, one honest line, and where to start. */
function NotStartedCard({
  label,
  note,
  href,
  action,
}: {
  label: string;
  note: string;
  href: string;
  action?: string;
}) {
  return (
    <div className={card}>
      <div>
        <div className="flex items-center justify-between">
          <span className={`${cardLabel} text-ink-secondary`}>{label}</span>
          {action && (
            <Link
              href={href}
              className="tap-area text-[11px] font-medium text-plum hover:underline"
            >
              {action}
            </Link>
          )}
        </div>
        <div className="mt-2">
          <span className="font-display text-3xl leading-none text-ink-secondary/60 lg:text-[38px]">
            —
          </span>
        </div>
      </div>
      <div className="mt-6 border-t border-border/40 pt-3 text-[11px] text-ink-secondary">
        <Link href={href} className="tap-area hover:text-plum hover:underline">
          {note}
        </Link>
      </div>
    </div>
  );
}

/**
 * The RSVP card: replies so far, each guest counted once (attending, declined, not replied, out
 * of the guests invited). Before anyone is invited it says where to start.
 */
function RsvpCard({ overall }: { overall: Dashboard["rsvp"]["overall"] }) {
  if (overall.invited === 0) {
    return (
      <NotStartedCard
        label="RSVP"
        note="Add guests to events, then send invitations"
        href="/invitations"
        action="Open Invitations"
      />
    );
  }
  const small = [
    { label: "Invited", value: overall.invited },
    { label: "Declined", value: overall.declined },
    { label: "Not replied", value: overall.notReplied },
  ];
  return (
    <div className={card}>
      <div>
        <span className={`${cardLabel} text-ink-secondary`}>RSVP</span>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="font-display text-3xl leading-none text-ink lg:text-[38px]">
            {overall.attending}
          </span>
          <span className="text-xs text-ink-secondary">of {overall.invited} attending</span>
        </div>
        <dl className="mt-3 grid grid-cols-3 gap-2 text-[11px] text-ink-secondary">
          {small.map((r) => (
            <div key={r.label}>
              <dd className="text-sm font-medium text-ink">{r.value}</dd>
              <dt>{r.label}</dt>
            </div>
          ))}
        </dl>
      </div>
      <div className="mt-3 border-t border-border/40 pt-3 text-[11px]">
        <Link href="/invitations" className="tap-area font-medium text-plum hover:underline">
          View invitations
        </Link>
      </div>
    </div>
  );
}

/** Total spent, from the expense log. The whole card opens Money. */
function MoneyCard({ money }: { money: Dashboard["money"] }) {
  const { totalSpentPaise, lastExpense } = money;
  return (
    <div className={`${card} relative`}>
      <div className="min-w-0">
        <div className="flex items-center justify-between">
          <span className={`${cardLabel} text-ink-secondary`}>Total spent</span>
          <Link
            href="/money"
            className="text-[11px] font-medium text-plum after:absolute after:inset-0 after:rounded-card hover:underline"
          >
            Open Money
          </Link>
        </div>
        <div className="mt-2">
          <span className="font-display text-3xl leading-none tracking-tight [overflow-wrap:anywhere] text-ink lg:text-[36px]">
            {formatPaise(totalSpentPaise)}
          </span>
        </div>
        {lastExpense && (
          <p className="mt-2.5 line-clamp-2 text-[11px] leading-relaxed [overflow-wrap:anywhere] text-ink-secondary">
            Last added: {lastExpense.description} · {formatPaise(lastExpense.amountPaise)} ·{" "}
            {formatDayMonth(lastExpense.date)}
          </p>
        )}
      </div>
      {!lastExpense && (
        <p className="mt-6 border-t border-border/40 pt-3 text-[11px] text-ink-secondary">
          Nothing spent yet
        </p>
      )}
    </div>
  );
}

/** The top row: countdown, RSVP, total spent and task progress. */
export function StatCards({ data }: { data: Dashboard }) {
  const { wedding, tasks } = data;
  const { number, label } = countdown(wedding.daysToGo);
  const progress = taskProgress(tasks);

  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
      <div className="flex flex-col justify-between rounded-card border border-plum bg-plum p-5 text-surface shadow-2xs">
        <div>
          <span className={`${cardLabel} text-champagne`}>Countdown</span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-display text-4xl leading-none tracking-tight lg:text-[42px]">
              {number}
            </span>
            <span className="text-xs text-surface/80">{label}</span>
          </div>
        </div>
        <p className="mt-4 text-[11px] text-surface/70">{formatDateWithDay(wedding.weddingDate)}</p>
      </div>

      <RsvpCard overall={data.rsvp.overall} />

      <MoneyCard money={data.money} />

      {tasks.total === 0 ? (
        <NotStartedCard label="Tasks" note="No tasks yet" href="/tasks" action="Add task" />
      ) : (
        <div className={card}>
          <div>
            <span className={`${cardLabel} text-ink-secondary`}>Tasks</span>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-display text-3xl leading-none text-ink lg:text-[38px]">
                {tasks.done} of {tasks.total}
              </span>
              <span className="text-xs text-ink-secondary">done</span>
            </div>
            <div
              role="progressbar"
              aria-label="Tasks done"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
              className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-mist"
            >
              <div className="h-full rounded-full bg-plum" style={{ width: `${progress}%` }} />
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-border/40 pt-3 text-[11px]">
            <span className="text-ink-secondary">{tasks.pending} pending</span>
            {tasks.overdue > 0 ? (
              <Link
                href="/tasks?view=overdue"
                className="tap-area font-medium text-error hover:underline"
              >
                {tasks.overdue} overdue
              </Link>
            ) : (
              <span className="text-ink-secondary">None overdue</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
