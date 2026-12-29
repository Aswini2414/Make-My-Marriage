import { NextResponse } from "next/server";
import { parseQuery } from "@/lib/api";
import { getGallery } from "@/modules/photos/gallery";
import { galleryQuerySchema } from "@/modules/photos/schema";
import { publicSiteRoute } from "@/modules/website/http";

// Public: the gallery of a published website whose gallery is on. Never a hidden photo. Never
// cached, so a hide shows at once.
export const GET = publicSiteRoute(async (slug, req) => {
  const res = NextResponse.json(await getGallery(slug, parseQuery(req, galleryQuerySchema)));
  res.headers.set("Cache-Control", "no-store");
  return res;
});
