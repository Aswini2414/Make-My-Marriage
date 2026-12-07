import { formatPaise } from "@/lib/money";
import { dateLabel } from "@/modules/money/format";
import { CATEGORY_LABELS } from "@/modules/money/schema";
import type { ExpenseSummary } from "@/modules/money/types";

const card = "rounded-card border border-border bg-surface p-4 shadow-card sm:p-5";
const label = "mb-1.5 block text-xs text-ink-secondary";
const value = "block text-[22px] leading-snug font-medium tracking-tight text-ink tabular-nums";

/**
 * The four numbers above the log. They always count the whole wedding: the summary API has no
 * filters, so these do not change with the filters below.
 */
export function SummaryCards({ summary }: { summary: ExpenseSummary }) {
  const top = summary.byCategory[0];
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
      <div className={card}>
        <span className={label}>Total spent</span>
        <span className={value}>{formatPaise(summary.totalPaise)}</span>
      </div>
      <div className={card}>
        <span className={label}>Expenses logged</span>
        <span className={value}>{summary.count}</span>
      </div>
      <div className={card}>
        <span className={label}>Biggest category</span>
        {top ? (
          // One line when it fits, two on a narrow screen: the name, then the amount.
          <span className={`${value} break-words`}>
            {CATEGORY_LABELS[top.category]} {formatPaise(top.totalPaise)}
          </span>
        ) : (
          <span className={`${value} text-ink-secondary`}>None yet</span>
        )}
      </div>
      <div className={card}>
        <span className={label}>Last expense</span>
        <span className={`${value} ${summary.lastDate ? "" : "text-ink-secondary"}`}>
          {summary.lastDate ? dateLabel(summary.lastDate) : "None yet"}
        </span>
      </div>
    </div>
  );
}
