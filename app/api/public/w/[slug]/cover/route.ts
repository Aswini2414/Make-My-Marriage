import { NextResponse } from "next/server";
import { publicSiteRoute } from "@/modules/website/http";
import { getPublicCover } from "@/modules/website/public";

// The cover photo of a published website, sent by the server from private storage. It is not a
// redirect: a redirect would hand out a signed storage link, which holds the storage host and the
// object key. Cached for a minute, like the page data, so an unpublish reaches everyone quickly.
export const GET = publicSiteRoute(async (slug) => {
  const { bytes, contentType } = await getPublicCover(slug);
  return new NextResponse(bytes as unknown as BodyInit, {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=60, s-maxage=60",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
});
