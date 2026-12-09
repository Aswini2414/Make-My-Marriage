import { requireMember } from "@/lib/access";
import { handler, json, parseQuery } from "@/lib/api";
import { mapsSearchQuery, mapsSearchUrl } from "@/modules/vendors/schema";
import { assertCategory } from "@/modules/vendors/service";

// No database and no network: the address is built from the words alone.
export const GET = handler(async (req) => {
  await requireMember(req);
  const { category, city } = parseQuery(req, mapsSearchQuery);
  assertCategory(category);
  return json({ url: mapsSearchUrl(category, city) });
});
