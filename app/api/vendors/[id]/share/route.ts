import { requireMember } from "@/lib/access";
import { handler, json } from "@/lib/api";
import { shareVendor } from "@/modules/vendors/service";

export const POST = handler(async (req, ctx: RouteContext<"/api/vendors/[id]/share">) => {
  const { membership } = await requireMember(req);
  const { id } = await ctx.params;
  return json(await shareVendor(membership.weddingId, membership.userId, id));
});
