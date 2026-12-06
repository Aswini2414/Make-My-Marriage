import { requireMember } from "@/lib/access";
import { handler, parseQuery } from "@/lib/api";
import { exportExpenses, xlsxResponse } from "@/modules/money/service";
import { expenseFilters } from "@/modules/money/schema";

export const GET = handler(async (req) => {
  const { membership } = await requireMember(req);
  const file = await exportExpenses(membership.weddingId, parseQuery(req, expenseFilters));
  return xlsxResponse(file, "expenses");
});
