import { requireMember } from "@/lib/access";
import { handler, json } from "@/lib/api";
import { noindexHeaders } from "@/lib/robots";
import { getPreviewWebsite } from "@/modules/website/public";

// Admin or Manager: their own website as a visitor would see it, published or not. The wedding
// comes from the session. Never kept by a shared cache.
export const GET = handler(async (req) => {
  const { membership } = await requireMember(req);
  const res = json(await getPreviewWebsite(membership.weddingId));
  res.headers.set("Cache-Control", "private, no-store");
  for (const [name, value] of Object.entries(noindexHeaders())) res.headers.set(name, value);
  return res;
});
