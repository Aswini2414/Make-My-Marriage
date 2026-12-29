import { requireMember } from "@/lib/access";
import { handler, json, noContent, parseBody } from "@/lib/api";
import { photoPatchSchema } from "@/modules/photos/schema";
import { deletePhoto, setHidden } from "@/modules/photos/service";

export const PATCH = handler(async (req, ctx: RouteContext<"/api/photos/[id]">) => {
  const { membership } = await requireMember(req);
  const { id } = await ctx.params;
  const { hidden } = await parseBody(req, photoPatchSchema);
  return json({ photo: await setHidden(membership.weddingId, id, hidden) });
});

export const DELETE = handler(async (req, ctx: RouteContext<"/api/photos/[id]">) => {
  const { membership } = await requireMember(req);
  const { id } = await ctx.params;
  await deletePhoto(membership.weddingId, id);
  return noContent();
});
