import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { cache } from "react";
import { SiteMessage } from "@/components/site/SiteMessage";
import { loadThemeArt } from "@/components/site/themeArt";
import { WeddingSite } from "@/components/site/WeddingSite";
import { clientIpFromHeaders } from "@/lib/api";
import { maybeUser } from "@/lib/page-access";
import { siteMetadata } from "@/modules/website/metadata";
import { loadSitePage } from "@/modules/website/page-data";
import { shownTheme } from "@/modules/website/themes";

// The public wedding website, rendered on the server for every request, so an unpublish takes
// effect at once. next.config.ts sends X-Robots-Tag for /w/; the metadata adds the meta tag.
export const dynamic = "force-dynamic";

/** Once per request: the metadata and the page share it, and the visit is counted once. */
const load = cache(async (slug: string, preview: boolean) => {
  const user = preview ? await maybeUser() : null;
  return loadSitePage(slug, user?.id ?? null, clientIpFromHeaders(await headers()));
});

export async function generateMetadata(props: PageProps<"/w/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const query = await props.searchParams;
  return siteMetadata(slug, await load(slug, query.preview === "1"));
}

export default async function WeddingWebsitePage(props: PageProps<"/w/[slug]">) {
  const { slug } = await props.params;
  const query = await props.searchParams;
  const page = await load(slug, query.preview === "1");

  // One "not available" page, with HTTP 404, for unknown and unpublished alike.
  if (page.status === "unavailable") notFound();
  if (page.status === "limited") {
    return <SiteMessage>Too many visits just now. Please try again in a minute.</SiteMessage>;
  }

  const asked = typeof query.theme === "string" ? query.theme : undefined;
  const theme = shownTheme(page.site.wedding.theme, asked, process.env.NODE_ENV === "production");
  return (
    <WeddingSite
      site={page.site}
      theme={theme}
      art={await loadThemeArt(theme)}
      preview={page.status === "preview"}
    />
  );
}
