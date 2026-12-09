import { requireMember } from "@/lib/access";
import { handler, json, parseBody, parseQuery } from "@/lib/api";
import { vendorFilters, createVendorSchema } from "@/modules/vendors/schema";
import { createVendor, listVendors } from "@/modules/vendors/service";

export const GET = handler(async (req) => {
  const { membership } = await requireMember(req);
  return json(await listVendors(membership.weddingId, parseQuery(req, vendorFilters)));
});

export const POST = handler(async (req) => {
  const { membership } = await requireMember(req);
  const input = await parseBody(req, createVendorSchema);
  return json({ vendor: await createVendor(membership.weddingId, membership.userId, input) }, 201);
});
