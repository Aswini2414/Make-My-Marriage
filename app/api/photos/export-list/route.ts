import { requireMember } from "@/lib/access";
import { handler, json, parseQuery } from "@/lib/api";
import { exportListSchema } from "@/modules/photos/schema";
import { exportList } from "@/modules/photos/service";

// Signed links for every photo, 100 to a page, for the browser to build a zip.
export const GET = handler(async (req) => {
  const { membership } = await requireMember(req);
  return json(await exportList(membership.weddingId, parseQuery(req, exportListSchema)));
});
