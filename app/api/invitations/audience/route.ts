import { requireMember } from "@/lib/access";
import { handler, json, parseBody } from "@/lib/api";
import { toObjectId } from "@/lib/ids";
import { connectDb } from "@/lib/db";
import { audienceCounts } from "@/modules/invitations/audience";
import { audienceSchema } from "@/modules/invitations/schema";

// How many emails a send would make, before it starts. A POST only because the guest ids can be
// many (never put in the address); it reads and writes nothing.
export const POST = handler(async (req) => {
  const { membership } = await requireMember(req);
  const input = await parseBody(req, audienceSchema);
  await connectDb();
  const res = json(await audienceCounts(toObjectId(membership.weddingId), input));
  res.headers.set("Cache-Control", "no-store");
  return res;
});
