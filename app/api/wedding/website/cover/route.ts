import { requireMember } from "@/lib/access";
import { handler, json, parseBody } from "@/lib/api";
import { coverFramingSchema, coverSchema } from "@/modules/website/schema";
import { removeCover, setCover, setCoverFraming } from "@/modules/website/service";

// Admin or Manager. The file comes from the uploads flow (purpose "cover").
export const PUT = handler(async (req) => {
  const { membership } = await requireMember(req);
  const { fileId } = await parseBody(req, coverSchema);
  return json({ website: await setCover(membership.weddingId, fileId) });
});

// How the photo is framed on the site: the focus point and the zoom. The photo is not changed.
export const PATCH = handler(async (req) => {
  const { membership } = await requireMember(req);
  const input = await parseBody(req, coverFramingSchema);
  return json({ website: await setCoverFraming(membership.weddingId, input) });
});

export const DELETE = handler(async (req) => {
  const { membership } = await requireMember(req);
  return json({ website: await removeCover(membership.weddingId) });
});
