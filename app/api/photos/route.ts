import { requireMember } from "@/lib/access";
import { handler, json, parseQuery } from "@/lib/api";
import { listPhotosSchema } from "@/modules/photos/schema";
import { listPhotos } from "@/modules/photos/service";

// Admin or Manager: every photo of the wedding, hidden ones too, newest first.
export const GET = handler(async (req) => {
  const { membership } = await requireMember(req);
  return json(await listPhotos(membership.weddingId, parseQuery(req, listPhotosSchema)));
});
