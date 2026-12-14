import { requireMember } from "@/lib/access";
import { handler, json, parseBody } from "@/lib/api";
import { updateWebsiteSchema } from "@/modules/website/schema";
import { getWebsite, updateWebsite } from "@/modules/website/service";

export const GET = handler(async (req) => {
  const { membership } = await requireMember(req);
  return json({ website: await getWebsite(membership.weddingId) });
});

// The theme and the gallery toggle: Admin or Manager.
export const PATCH = handler(async (req) => {
  const { membership } = await requireMember(req);
  const input = await parseBody(req, updateWebsiteSchema);
  return json({ website: await updateWebsite(membership.weddingId, input) });
});
