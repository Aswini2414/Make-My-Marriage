import { requireMember } from "@/lib/access";
import { handler, json, noContent, parseBody } from "@/lib/api";
import { updateVendorSchema } from "@/modules/vendors/schema";
import { deleteVendor, getVendor, updateVendor } from "@/modules/vendors/service";

export const GET = handler(async (req, ctx: RouteContext<"/api/vendors/[id]">) => {
  const { membership } = await requireMember(req);
  const { id } = await ctx.params;
  return json({ vendor: await getVendor(membership.weddingId, id) });
});

export const PATCH = handler(async (req, ctx: RouteContext<"/api/vendors/[id]">) => {
  const { membership } = await requireMember(req);
  const { id } = await ctx.params;
  const input = await parseBody(req, updateVendorSchema);
  return json({ vendor: await updateVendor(membership.weddingId, membership.userId, id, input) });
});

export const DELETE = handler(async (req, ctx: RouteContext<"/api/vendors/[id]">) => {
  const { membership } = await requireMember(req);
  const { id } = await ctx.params;
  await deleteVendor(membership.weddingId, id);
  return noContent();
});
