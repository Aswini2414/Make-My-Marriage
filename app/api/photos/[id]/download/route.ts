import { requireMember } from "@/lib/access";
import { handler, json } from "@/lib/api";
import { photoDownload } from "@/modules/photos/service";

// One photo as a download: a signed link that saves it under a file name.
export const GET = handler(async (req, ctx: RouteContext<"/api/photos/[id]/download">) => {
  const { membership } = await requireMember(req);
  const { id } = await ctx.params;
  return json(await photoDownload(membership.weddingId, id));
});
