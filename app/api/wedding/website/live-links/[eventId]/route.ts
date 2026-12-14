import { requireMember } from "@/lib/access";
import { handler, json, parseBody } from "@/lib/api";
import { ApiError } from "@/lib/errors";
import { eventIdParam, liveLinkSchema } from "@/modules/website/schema";
import { setLiveLink } from "@/modules/website/service";

// Admin or Manager. Another wedding's event answers 404, like an unknown one.
export const PUT = handler(
  async (req, ctx: RouteContext<"/api/wedding/website/live-links/[eventId]">) => {
    const { membership } = await requireMember(req);
    const { eventId } = await ctx.params;
    if (!eventIdParam.safeParse(eventId).success) throw new ApiError("NOT_FOUND");
    const { url } = await parseBody(req, liveLinkSchema);
    return json({ liveLink: await setLiveLink(membership.weddingId, eventId, url) });
  },
);
