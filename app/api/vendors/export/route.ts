import { requireMember } from "@/lib/access";
import { handler, parseQuery } from "@/lib/api";
import { xlsxResponse } from "@/modules/money/export";
import { exportVendors } from "@/modules/vendors/export";
import { vendorFilters } from "@/modules/vendors/schema";

export const GET = handler(async (req) => {
  const { membership } = await requireMember(req);
  const file = await exportVendors(membership.weddingId, parseQuery(req, vendorFilters));
  return xlsxResponse(file, "vendors");
});
