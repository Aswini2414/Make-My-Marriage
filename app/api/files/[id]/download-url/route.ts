import { requireMember } from "@/lib/access";
import { handler, json } from "@/lib/api";
import { getDownloadUrl } from "@/modules/files/service";

export const GET = handler(async (req, ctx: RouteContext<"/api/files/[id]/download-url">) => {
  const { membership } = await requireMember(req);
  const { id } = await ctx.params;
  return json(await getDownloadUrl(membership.weddingId, id));
});
