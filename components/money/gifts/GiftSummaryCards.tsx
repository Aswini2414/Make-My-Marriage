import { formatPaise } from "@/lib/money";
import type { GiftSummary } from "@/modules/money/types";
import { StatCard, StatGrid } from "../StatCard";

/** The four numbers above the gift log. They count the whole wedding, whatever the filters say. */
export function GiftSummaryCards({ summary }: { summary: GiftSummary }) {
  return (
    <StatGrid>
      <StatCard label="Cash received">{formatPaise(summary.totalCashPaise)}</StatCard>
      <StatCard label="Gifts logged">{summary.giftCount.toLocaleString("en-IN")}</StatCard>
      <StatCard label="Return gifts given">
        {summary.returnGiftsDone.toLocaleString("en-IN")}
      </StatCard>
      <StatCard label="Return gifts pending">
        {summary.returnGiftsPending.toLocaleString("en-IN")}
      </StatCard>
    </StatGrid>
  );
}
