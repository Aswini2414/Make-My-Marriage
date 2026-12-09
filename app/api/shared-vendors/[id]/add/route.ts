import { requireMember } from "@/lib/access";
import { handler, json } from "@/lib/api";
import { addFromDirectory } from "@/modules/vendors/directory";

export const POST = handler(async (req, ctx: RouteContext<"/api/shared-vendors/[id]/add">) => {
  const { membership } = await requireMember(req);
  const { id } = await ctx.params;
  return json({ vendor: await addFromDirectory(membership.weddingId, membership.userId, id) }, 201);
});
