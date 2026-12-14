import { NextResponse } from "next/server";
import { publicSiteRoute } from "@/modules/website/http";
import { getPublicWebsite } from "@/modules/website/public";

// Public: no login. The address is the only input. A published website's content, and nothing
// else: see modules/website/public.ts. An unpublished or unknown address answers the same 404.
export const GET = publicSiteRoute(async (slug) => {
  const res = NextResponse.json(await getPublicWebsite(slug));
  // Shared caches may keep it for a minute, so an unpublish reaches everyone that quickly.
  res.headers.set("Cache-Control", "public, max-age=0, s-maxage=60");
  return res;
});
