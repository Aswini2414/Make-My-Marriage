import { formatPaise } from "@/lib/money";
import { dateLabel } from "@/modules/money/format";
import { CATEGORY_LABELS } from "@/modules/money/schema";
import type { ExpenseSummary } from "@/modules/money/types";
import { StatCard, StatGrid } from "./StatCard";

/**
 * The four numbers above the log. They always count the whole wedding: the summary API has no
 * filters, so these do not change with the filters below.
 */
export function SummaryCards({ summary }: { summary: ExpenseSummary }) {
  const top = summary.byCategory[0];
  return (
    <StatGrid>
      <StatCard label="Total spent">{formatPaise(summary.totalPaise)}</StatCard>
      <StatCard label="Expenses logged">{summary.count}</StatCard>
      {/* One line when it fits, two on a narrow screen: the name, then the amount. */}
      <StatCard label="Biggest category" muted={!top} wrap>
        {top ? `${CATEGORY_LABELS[top.category]} ${formatPaise(top.totalPaise)}` : "None yet"}
      </StatCard>
      <StatCard label="Last expense" muted={!summary.lastDate}>
        {summary.lastDate ? dateLabel(summary.lastDate) : "None yet"}
      </StatCard>
    </StatGrid>
  );
}
