import { requireMember } from "@/lib/access";
import { handler, json, parseBody } from "@/lib/api";
import { qrCodePatchSchema } from "@/modules/photos/schema";
import { setUploadsOpen } from "@/modules/qr/service";

// Admin or Manager: switch uploads on or off for one code.
export const PATCH = handler(async (req, ctx: RouteContext<"/api/qr-codes/[id]">) => {
  const { membership } = await requireMember(req);
  const { id } = await ctx.params;
  const { uploadsOpen } = await parseBody(req, qrCodePatchSchema);
  return json({ qrCode: await setUploadsOpen(membership.weddingId, id, uploadsOpen) });
});
