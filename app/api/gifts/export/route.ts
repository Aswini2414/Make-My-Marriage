import { requireMember } from "@/lib/access";
import { handler, parseQuery } from "@/lib/api";
import { exportGifts, xlsxResponse } from "@/modules/money/service";
import { giftFilters } from "@/modules/money/schema";

export const GET = handler(async (req) => {
  const { membership } = await requireMember(req);
  const file = await exportGifts(membership.weddingId, parseQuery(req, giftFilters));
  return xlsxResponse(file, "gifts");
});
