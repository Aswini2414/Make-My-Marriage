import { requireMember } from "@/lib/access";
import { handler, noContent } from "@/lib/api";
import { deleteFile } from "@/modules/files/service";

export const DELETE = handler(async (req, ctx: RouteContext<"/api/files/[id]">) => {
  const { membership } = await requireMember(req);
  const { id } = await ctx.params;
  await deleteFile(membership.weddingId, id);
  return noContent();
});
