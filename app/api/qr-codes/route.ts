import { requireMember } from "@/lib/access";
import { handler, json } from "@/lib/api";
import { listQrCodes } from "@/modules/qr/service";

// Admin or Manager: the whole-wedding code and one per event, with photo counts and storage.
export const GET = handler(async (req) => {
  const { membership } = await requireMember(req);
  return json(await listQrCodes(membership.weddingId));
});
