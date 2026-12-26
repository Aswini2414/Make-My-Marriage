import { loadThemeArt } from "@/components/site/themeArt";
import type { ThemeArt } from "@/components/site/themes/types";
import { THEMES, type Theme } from "@/modules/weddings/schema";

/** Every theme's artwork, loaded once (the page loads only the active one). */
export const ART = Object.fromEntries(
  await Promise.all(THEMES.map(async (t) => [t, await loadThemeArt(t)] as const)),
) as Record<Theme, ThemeArt>;
