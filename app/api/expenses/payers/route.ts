import { requireMember } from "@/lib/access";
import { handler, json } from "@/lib/api";
import { listPayers } from "@/modules/money/expenses";

export const GET = handler(async (req) => {
  const { membership } = await requireMember(req);
  return json({ items: await listPayers(membership.weddingId) });
});
