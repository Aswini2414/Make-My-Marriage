import type { Metadata } from "next";

// Search engines must not list guest-facing pages. One place says how, so the headers, the page
// metadata and robots.txt cannot drift apart. No server-only imports: next.config.ts, pages and
// routes all use it.

export const NOINDEX = "noindex, nofollow";

/** The header every public route and page sends. */
export const noindexHeaders = () => ({ "X-Robots-Tag": NOINDEX });

/** Page metadata for the same rule (a `robots` meta tag). */
export const noindexMetadata: Metadata = { robots: { index: false, follow: false } };

/** Paths that robots.txt asks crawlers to stay out of. */
export const ROBOTS_DISALLOW = ["/api/", "/w/", "/i/", "/u/"];
