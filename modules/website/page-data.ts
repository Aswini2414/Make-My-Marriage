import "server-only";
import { connectDb } from "@/lib/db";
import { ApiError } from "@/lib/errors";
import { Membership } from "@/modules/members/model";
import { Wedding } from "@/modules/weddings/model";
import { limitPublicSite } from "./limits";
import { getPreviewWebsite, getPublicWebsite, type PublicWebsite } from "./public";

// What the page at /w/<slug> shows a given visitor. Like the invitation page, it calls the
// services directly: the same data as the public API, without a request to ourselves.

export type SitePage =
  | { status: "public"; site: PublicWebsite }
  /** A member looking at their own unpublished site. */
  | { status: "preview"; site: PublicWebsite }
  | { status: "unavailable" }
  | { status: "limited" };

/** The member's wedding id when this address is their wedding's and it is not published. */
async function unpublishedOwn(slug: string, userId: string): Promise<string | null> {
  await connectDb();
  const membership = await Membership.findOne({ userId, status: "active" })
    .select("weddingId")
    .lean();
  if (!membership) return null;
  const own = await Wedding.exists({
    _id: membership.weddingId,
    slug,
    websitePublished: false,
  });
  return own ? String(membership.weddingId) : null;
}

/**
 * `previewUserId` is the signed-in account when the address asked for `?preview=1`. Anyone who
 * is not a member of the wedding with this address gets exactly what a visitor gets.
 */
export async function loadSitePage(
  slug: string,
  previewUserId: string | null,
  ip: string,
): Promise<SitePage> {
  try {
    if (previewUserId) {
      const weddingId = await unpublishedOwn(slug, previewUserId);
      if (weddingId) return { status: "preview", site: await getPreviewWebsite(weddingId) };
    }
    await limitPublicSite(ip);
    return { status: "public", site: await getPublicWebsite(slug) };
  } catch (err) {
    if (err instanceof ApiError && err.code === "WEDDING_NOT_FOUND") {
      return { status: "unavailable" };
    }
    if (err instanceof ApiError && err.code === "RATE_LIMITED") return { status: "limited" };
    throw err;
  }
}
