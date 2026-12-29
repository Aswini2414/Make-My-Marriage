import { NextResponse } from "next/server";
import { getGalleryImageUrl } from "@/modules/photos/gallery";
import { galleryImageRoute } from "@/modules/photos/http";

// A gallery photo: a redirect to a signed link that lasts one minute. Hidden, deleted, unknown
// and gallery-off photos all answer the same 404.
export const GET = galleryImageRoute(async (publicKey) => {
  const res = NextResponse.redirect(await getGalleryImageUrl(publicKey, "thumb"), 302);
  res.headers.set("Cache-Control", "no-store");
  return res;
});
