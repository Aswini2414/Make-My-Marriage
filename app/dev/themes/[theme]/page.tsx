import { notFound } from "next/navigation";
import { loadThemeArt } from "@/components/site/themeArt";
import { WeddingSite } from "@/components/site/WeddingSite";
import { sampleSite, GALLERY_COVERS, type GalleryCover } from "@/modules/website/sample";
import { THEMES, type Theme } from "@/modules/weddings/schema";

// Development only: one theme drawn by the real site component from made-up data. 404 in
// production, before anything else. `?cover=none|fill|fit-portrait|fit-landscape`,
// `?symbol=off`, `?countdown=off`, `?motion=off` (decoration still, as under reduced motion).
export const dynamic = "force-dynamic";

export default async function ThemePreview(props: PageProps<"/dev/themes/[theme]">) {
  if (process.env.NODE_ENV === "production") notFound();
  const { theme } = await props.params;
  if (!(THEMES as readonly string[]).includes(theme)) notFound();
  const q = await props.searchParams;
  const cover = (GALLERY_COVERS as readonly string[]).includes(String(q.cover))
    ? (q.cover as GalleryCover)
    : "fill";
  const site = sampleSite(theme, {
    cover,
    symbol: q.symbol !== "off",
    countdown: q.countdown !== "off",
  });
  const art = await loadThemeArt(theme as Theme);
  return <WeddingSite site={site} theme={theme as Theme} art={art} still={q.motion === "off"} />;
}
