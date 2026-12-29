import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { clientIp, handler } from "@/lib/api";
import { ApiError, errorResponse } from "@/lib/errors";
import { noindexHeaders } from "@/lib/robots";
import { limitPublicSite } from "./limits";

type Ctx = { params: Promise<{ slug: string }> };

/**
 * The wrapper of the two public website routes: the per-address rate limit, search-engine
 * headers on every answer, and "not found" (and any other error) never cached. A found answer
 * is cached for at most a minute by shared caches (the route sets it), which is how long an
 * unpublish may take to reach everyone.
 */
export function publicSiteRoute(build: (slug: string, req: NextRequest) => Promise<NextResponse>) {
  return handler(async (req, ctx: Ctx) => {
    const { slug } = await ctx.params;
    let res: NextResponse;
    try {
      await limitPublicSite(clientIp(req));
      res = await build(slug, req);
    } catch (err) {
      if (!(err instanceof ApiError)) throw err;
      res = errorResponse(err);
      res.headers.set("Cache-Control", "no-store");
    }
    for (const [name, value] of Object.entries(noindexHeaders())) res.headers.set(name, value);
    return res;
  });
}
