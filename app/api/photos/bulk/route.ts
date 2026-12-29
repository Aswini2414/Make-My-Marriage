import { requireMember } from "@/lib/access";
import { handler, json, parseBody } from "@/lib/api";
import { bulkSchema } from "@/modules/photos/schema";
import { bulkPhotos } from "@/modules/photos/service";

// Up to 200 photos at once; every one must be this wedding's or nothing changes.
export const POST = handler(async (req) => {
  const { membership } = await requireMember(req);
  const { action, ids } = await parseBody(req, bulkSchema);
  return json(await bulkPhotos(membership.weddingId, action, ids));
});
