import { requireMember } from "@/lib/access";
import { handler, json } from "@/lib/api";
import { invitationSummary } from "@/modules/invitations/summary";

// The numbers on the Invitations page. Any Admin or Manager.
export const GET = handler(async (req) => {
  const { membership } = await requireMember(req);
  return json(await invitationSummary(membership.weddingId));
});
