import { requireMember } from "@/lib/access";
import { handler, json, parseBody, parseQuery } from "@/lib/api";
import { createGift, listGifts } from "@/modules/money/service";
import { createGiftSchema, listGiftsQuery } from "@/modules/money/schema";

export const GET = handler(async (req) => {
  const { membership } = await requireMember(req);
  return json(await listGifts(membership.weddingId, parseQuery(req, listGiftsQuery)));
});

export const POST = handler(async (req) => {
  const { membership } = await requireMember(req);
  const input = await parseBody(req, createGiftSchema);
  return json({ gift: await createGift(membership.weddingId, membership.userId, input) }, 201);
});
