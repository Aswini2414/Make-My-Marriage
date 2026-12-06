import { requireMember } from "@/lib/access";
import { handler, json, noContent, parseBody } from "@/lib/api";
import { deleteGift, getGift, updateGift } from "@/modules/money/service";
import { updateGiftSchema } from "@/modules/money/schema";

export const GET = handler(async (req, ctx: RouteContext<"/api/gifts/[id]">) => {
  const { membership } = await requireMember(req);
  const { id } = await ctx.params;
  return json({ gift: await getGift(membership.weddingId, id) });
});

export const PATCH = handler(async (req, ctx: RouteContext<"/api/gifts/[id]">) => {
  const { membership } = await requireMember(req);
  const { id } = await ctx.params;
  const input = await parseBody(req, updateGiftSchema);
  return json({ gift: await updateGift(membership.weddingId, id, input) });
});

export const DELETE = handler(async (req, ctx: RouteContext<"/api/gifts/[id]">) => {
  const { membership } = await requireMember(req);
  const { id } = await ctx.params;
  await deleteGift(membership.weddingId, id);
  return noContent();
});
