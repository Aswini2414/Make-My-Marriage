import type { Theme } from "@/modules/weddings/schema";
import type { ThemeArt } from "./themes/types";

// Each theme's artwork is its own module and is imported only when that theme is drawn, so a guest
// receives one theme's artwork and no theme's artwork enters the browser bundle (nothing that
// imports a theme file is a client component; tests check it).
const LOADERS: Record<Theme, () => Promise<{ default: ThemeArt }>> = {
  kalyanam: () => import("./themes/kalyanam"),
  jasmine: () => import("./themes/jasmine"),
  studio: () => import("./themes/studio"),
  blush: () => import("./themes/blush"),
  gopuram: () => import("./themes/gopuram"),
  mayuri: () => import("./themes/mayuri"),
  pushpa: () => import("./themes/pushpa"),
  grace: () => import("./themes/grace"),
  linen: () => import("./themes/linen"),
};

export async function loadThemeArt(theme: Theme): Promise<ThemeArt> {
  return (await LOADERS[theme]()).default;
}

/** The theme modules' file names, for the checks that no client file imports one. */
export const THEME_ART_FILES = Object.keys(LOADERS);
