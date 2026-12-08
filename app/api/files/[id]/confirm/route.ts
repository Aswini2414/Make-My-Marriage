import { requireMember } from "@/lib/access";
import { handler, json } from "@/lib/api";
import { confirmUpload } from "@/modules/files/service";

export const POST = handler(async (req, ctx: RouteContext<"/api/files/[id]/confirm">) => {
  const { membership } = await requireMember(req);
  const { id } = await ctx.params;
  return json({ file: await confirmUpload(membership.weddingId, id) });
});
