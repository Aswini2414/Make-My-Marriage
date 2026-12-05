import { requireMember } from "@/lib/access";
import { handler, json } from "@/lib/api";
import { expenseSummary } from "@/modules/money/expenses";

export const GET = handler(async (req) => {
  const { membership } = await requireMember(req);
  return json(await expenseSummary(membership.weddingId));
});
