import { requireMember } from "@/lib/access";
import { handler, json, parseQuery } from "@/lib/api";
import { browseShared } from "@/modules/vendors/directory";
import { browseSharedQuery } from "@/modules/vendors/schema";

export const GET = handler(async (req) => {
  const { membership } = await requireMember(req);
  return json(await browseShared(membership.weddingId, parseQuery(req, browseSharedQuery)));
});
