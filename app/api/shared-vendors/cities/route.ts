import { requireMember } from "@/lib/access";
import { handler, json, parseQuery } from "@/lib/api";
import { sharedCities } from "@/modules/vendors/directory";
import { sharedCitiesQuery } from "@/modules/vendors/schema";

export const GET = handler(async (req) => {
  await requireMember(req);
  const { category } = parseQuery(req, sharedCitiesQuery);
  return json({ items: await sharedCities(category) });
});
