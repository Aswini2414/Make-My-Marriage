import { requireMember } from "@/lib/access";
import { handler, json, parseBody } from "@/lib/api";
import { changeSlugSchema } from "@/modules/website/schema";
import { changeSlug } from "@/modules/website/service";

// Admins only. Takes effect at once; the old address is not kept or redirected.
export const PUT = handler(async (req) => {
  const { membership } = await requireMember(req, "admin");
  const { slug } = await parseBody(req, changeSlugSchema);
  return json({ website: await changeSlug(membership.weddingId, slug) });
});
