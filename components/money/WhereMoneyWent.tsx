import { type BarRow, barRows } from "@/modules/money/format";
import { CATEGORY_LABELS } from "@/modules/money/schema";
import type { ExpenseSummary } from "@/modules/money/types";

function Column({ title, rows }: { title: string; rows: BarRow[] }) {
  return (
    <section aria-label={title}>
      <h3 className="mb-3 font-sans text-[11px] font-medium tracking-[0.12em] text-ink-secondary uppercase">
        {title}
      </h3>
      {rows.length === 0 ? (
        <p className="text-[13px] text-ink-secondary">Nothing yet.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((row) => (
            <li key={row.key}>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-[13px]">
                <span className="min-w-0 truncate text-ink">{row.name}</span>
                <span className="shrink-0 font-medium text-ink tabular-nums">{row.amount}</span>
              </div>
              <div
                className="h-1.5 w-full overflow-hidden rounded-full bg-lilac"
                aria-hidden="true"
              >
                <div className="h-full rounded-full bg-plum" style={{ width: `${row.percent}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Three top-six lists with thin bars, each relative to its own largest line. */
export function WhereMoneyWent({
  summary,
  filtered,
}: {
  summary: ExpenseSummary;
  /** True while filters are on: this panel still covers every expense, and says so. */
  filtered: boolean;
}) {
  const categories = barRows(summary.byCategory, (r) => ({
    key: r.category,
    name: CATEGORY_LABELS[r.category],
    paise: r.totalPaise,
  }));
  const events = barRows(summary.byEvent, (r) => ({
    key: r.eventId ?? "none",
    name: r.name,
    paise: r.totalPaise,
  }));
  const payers = barRows(summary.byPaidBy, (r) => ({
    key: r.paidBy,
    name: r.paidBy,
    paise: r.totalPaise,
  }));
  return (
    <section
      aria-labelledby="where-money-went"
      className="rounded-card border border-border bg-surface p-5 shadow-card sm:p-6"
    >
      <h2 id="where-money-went" className="font-display text-[22px] text-ink">
        Where the money went
      </h2>
      {filtered && (
        <p className="mt-1 text-xs text-ink-secondary">All expenses, not only the filtered rows.</p>
      )}
      <div className="mt-5 grid grid-cols-1 gap-8 md:grid-cols-3">
        <Column title="By category" rows={categories} />
        <Column title="By event" rows={events} />
        <Column title="Paid by" rows={payers} />
      </div>
    </section>
  );
}
