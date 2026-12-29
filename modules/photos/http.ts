import "server-only";
import { NextResponse } from "next/server";
import { clientIp, handler } from "@/lib/api";
import { ZodError } from "zod";
import { ApiError, errorResponse, zodToFields } from "@/lib/errors";
import { canLimitByIp, MINUTE, reserve } from "@/lib/rate-limit";
import { noindexHeaders } from "@/lib/robots";

// Wrappers of the public photo routes: search-engine headers on every answer, errors never cached,
// and no cookie or CORS header is ever set.

const IMAGE_REQUESTS_PER_MINUTE = 600;

function finish(res: NextResponse): NextResponse {
  for (const [name, value] of Object.entries(noindexHeaders())) res.headers.set(name, value);
  return res;
}

function failed(err: ApiError): NextResponse {
  const res = errorResponse(err);
  res.headers.set("Cache-Control", "no-store");
  return finish(res);
}

/** A public route behind an upload token: `build` gets the token and the caller's address. */
export function uploadRoute(
  build: (req: Request, token: string, ip: string) => Promise<NextResponse>,
) {
  return handler(async (req, ctx: { params: Promise<{ token: string }> }) => {
    const { token } = await ctx.params;
    try {
      const res = await build(req, token, clientIp(req));
      res.headers.set("Cache-Control", "no-store");
      return finish(res);
    } catch (err) {
      if (err instanceof ZodError) {
        return failed(new ApiError("VALIDATION_FAILED", undefined, { fields: zodToFields(err) }));
      }
      if (!(err instanceof ApiError)) throw err;
      return failed(err);
    }
  });
}

/**
 * The gallery image redirects: a higher limit than the page data, because one page of 24 photos
 * is 24 requests. Every failure is the same 404.
 */
export function galleryImageRoute(build: (publicKey: string) => Promise<NextResponse>) {
  return handler(async (req, ctx: { params: Promise<{ publicKey: string }> }) => {
    const { publicKey } = await ctx.params;
    const ip = clientIp(req);
    try {
      if (ip !== "unknown" && canLimitByIp(ip)) {
        await reserve(`photo-image:ip:${ip}`, IMAGE_REQUESTS_PER_MINUTE, MINUTE);
      }
      return finish(await build(publicKey));
    } catch (err) {
      if (!(err instanceof ApiError)) throw err;
      return failed(err);
    }
  });
}
