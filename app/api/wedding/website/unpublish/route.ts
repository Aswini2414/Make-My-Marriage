import { requireMember } from "@/lib/access";
import { handler, json } from "@/lib/api";
import { setPublished } from "@/modules/website/service";

// Admins only. Reaches visitors within a minute (public answers are cached that long).
export const POST = handler(async (req) => {
  const { membership } = await requireMember(req, "admin");
  return json({ website: await setPublished(membership.weddingId, false) });
});
