import { requireMember } from "@/lib/access";
import { handler, json, parseBody } from "@/lib/api";
import { coverSchema } from "@/modules/website/schema";
import { removeCover, setCover } from "@/modules/website/service";

// Admin or Manager. The file comes from the uploads flow (purpose "cover").
export const PUT = handler(async (req) => {
  const { membership } = await requireMember(req);
  const { fileId } = await parseBody(req, coverSchema);
  return json({ website: await setCover(membership.weddingId, fileId) });
});

export const DELETE = handler(async (req) => {
  const { membership } = await requireMember(req);
  return json({ website: await removeCover(membership.weddingId) });
});
