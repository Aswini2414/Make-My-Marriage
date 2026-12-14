import { requireMember } from "@/lib/access";
import { handler, json } from "@/lib/api";
import { setPublished } from "@/modules/website/service";

// Admins only.
export const POST = handler(async (req) => {
  const { membership } = await requireMember(req, "admin");
  return json({ website: await setPublished(membership.weddingId, true) });
});
