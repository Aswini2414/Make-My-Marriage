import { requireMember } from "@/lib/access";
import { handler, json, noContent, parseBody } from "@/lib/api";
import { deleteExpense, getExpense, updateExpense } from "@/modules/money/expenses";
import { updateExpenseSchema } from "@/modules/money/schema";

export const GET = handler(async (req, ctx: RouteContext<"/api/expenses/[id]">) => {
  const { membership } = await requireMember(req);
  const { id } = await ctx.params;
  return json({ expense: await getExpense(membership.weddingId, id) });
});

export const PATCH = handler(async (req, ctx: RouteContext<"/api/expenses/[id]">) => {
  const { membership } = await requireMember(req);
  const { id } = await ctx.params;
  const input = await parseBody(req, updateExpenseSchema);
  return json({ expense: await updateExpense(membership.weddingId, id, input) });
});

export const DELETE = handler(async (req, ctx: RouteContext<"/api/expenses/[id]">) => {
  const { membership } = await requireMember(req);
  const { id } = await ctx.params;
  await deleteExpense(membership.weddingId, id);
  return noContent();
});
