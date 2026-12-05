import { requireMember } from "@/lib/access";
import { handler, json, parseBody, parseQuery } from "@/lib/api";
import { createExpense, listExpenses } from "@/modules/money/expenses";
import { createExpenseSchema, listExpensesQuery } from "@/modules/money/schema";

export const GET = handler(async (req) => {
  const { membership } = await requireMember(req);
  return json(await listExpenses(membership.weddingId, parseQuery(req, listExpensesQuery)));
});

export const POST = handler(async (req) => {
  const { membership } = await requireMember(req);
  const input = await parseBody(req, createExpenseSchema);
  return json(
    { expense: await createExpense(membership.weddingId, membership.userId, input) },
    201,
  );
});
