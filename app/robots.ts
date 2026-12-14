import type { MetadataRoute } from "next";
import { ROBOTS_DISALLOW } from "@/lib/robots";

// Two layers keep guest-facing pages out of search results. Here robots.txt asks well-behaved
// crawlers to stay out of the API and of the wedding website, invitation and upload pages. Each of
// those also sends an X-Robots-Tag header (next.config.ts, lib/robots.ts) and the pages carry a
// robots meta tag, for a crawler that ignores robots.txt. (A crawler that obeys robots.txt never
// reads the noindex, so an address linked from another site could still show as a bare link.)
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ROBOTS_DISALLOW },
  };
}
