import type { Metadata } from "next";
import { formatDate } from "@/lib/dates";
import { noindexMetadata } from "@/lib/robots";
import type { SitePage } from "./page-data";
import { shownTheme } from "./themes";

// The page's title and link preview. Paths are made absolute by `metadataBase` (APP_URL) in the
// root layout. The page is noindex, but chat apps still read these tags to draw a preview.

export const defaultShareImage = (theme: string) => `/og/wedding/${theme}`;

export function siteMetadata(slug: string, page: SitePage): Metadata {
  // Unknown and unpublished say the same nothing.
  if (page.status === "unavailable" || page.status === "limited") {
    return { ...noindexMetadata, title: { absolute: "Wedding website" }, description: null };
  }
  const { brideName, groomName, weddingDate, coverUrl, theme } = page.site.wedding;
  const title = `${brideName} & ${groomName}`;
  const description = `Join us for our wedding on ${formatDate(weddingDate)}.`;
  // A preview's cover is a signed storage link: it must never be written into a tag.
  const cover = page.status === "public" ? coverUrl : null;
  const image = cover
    ? { url: cover, alt: title }
    : {
        url: defaultShareImage(shownTheme(theme, undefined, true)),
        alt: title,
        width: 1200,
        height: 630,
      };
  return {
    ...noindexMetadata,
    title: { absolute: title },
    description,
    openGraph: {
      type: "website",
      title,
      description,
      url: `/w/${slug}`,
      siteName: "Make My Marriage",
      images: [image],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}
