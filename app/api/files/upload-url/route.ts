import { requireMember } from "@/lib/access";
import { handler, json, parseBody } from "@/lib/api";
import { HOUR, reserve } from "@/lib/rate-limit";
import { uploadUrlSchema } from "@/modules/files/schema";
import { createUpload } from "@/modules/files/service";

export const POST = handler(async (req) => {
  const { user, membership } = await requireMember(req);
  const input = await parseBody(req, uploadUrlSchema);
  // 30 upload links per member per hour. The place is kept even if the request then fails.
  await reserve(`upload-url:${user.id}`, 30, HOUR);
  return json(await createUpload(membership.weddingId, user.id, input), 201);
});
