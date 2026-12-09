import { requireMember } from "@/lib/access";
import { handler, noContent } from "@/lib/api";
import { reportShared } from "@/modules/vendors/directory";

export const POST = handler(async (req, ctx: RouteContext<"/api/shared-vendors/[id]/report">) => {
  const { membership } = await requireMember(req);
  const { id } = await ctx.params;
  await reportShared(membership.weddingId, membership.userId, id);
  return noContent();
});
