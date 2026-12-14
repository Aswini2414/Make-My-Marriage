import { requireMember } from "@/lib/access";
import { handler, json, parseQuery } from "@/lib/api";
import { limitSlugChecks } from "@/modules/website/limits";
import { slugAvailableQuery } from "@/modules/weddings/schema";
import { checkSlug } from "@/modules/weddings/service";

export const GET = handler(async (req) => {
  const { user, membership } = await requireMember(req);
  const { slug } = parseQuery(req, slugAvailableQuery);
  await limitSlugChecks(user.id);
  return json(await checkSlug(membership.weddingId, slug));
});
