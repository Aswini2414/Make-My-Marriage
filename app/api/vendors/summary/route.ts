import { requireMember } from "@/lib/access";
import { handler, json } from "@/lib/api";
import { vendorSummary } from "@/modules/vendors/service";

export const GET = handler(async (req) => {
  const { membership } = await requireMember(req);
  return json(await vendorSummary(membership.weddingId));
});
