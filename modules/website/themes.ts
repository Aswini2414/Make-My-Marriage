import { DEFAULT_THEME, THEMES, type Theme, toTheme } from "@/modules/weddings/schema";
import type { SiteFamily } from "./cover";

// The look of each wedding website theme: one place for the palettes and heading fonts, used by
// the theme tiles and the preview on the Website page, and by the public pages in 7C. No
// server-only imports.

export type ThemePalette = {
  /** The page behind everything. */
  page: string;
  /** Main text and headings. */
  text: string;
  /** The accent: rules, dates, small labels. */
  accent: string;
  /** A second colour for soft panels and buttons. */
  secondary: string;
  /** A tinted panel (cards, the cover's placeholder). */
  soft: string;
  /** Small labels in colour (dress code, dates): dark enough to read on `page` and `soft`. */
  accentText: string;
  /** Quieter running text, also readable on `page` and `soft`. */
  muted: string;
  /** The hero illustration's panel (Studio draws none: it is the page colour). */
  panel: string;
  /** Hairlines between sections, a solid colour that reads on `page`. */
  rule: string;
};

/** The garlands' flowers: the same in both themes that have one, as the design draws them. */
export const FLOWER_COLOURS = { marigold: "#E69F28", jasmine: "#FFFDF6" } as const;

export type ThemeLook = {
  label: string;
  /** Shown under the name on the theme tile. */
  mood: "Traditional" | "Modern";
  palette: ThemePalette;
  /** Which page layout draws the theme. The public page reads this, never a theme name. */
  family: SiteFamily;
  /** Which heading font the theme loads. */
  font: HeadingFont;
  /** The traditional layout's garland (traditional themes only; marigold when left out). */
  garland?: "marigold" | "jasmine";
  /** A CSS font-family stack, made from `font`. The font files are loaded by the page. */
  headingFont: string;
  headingStyle: "normal" | "italic";
  /** Which side of the split hero (a portrait photo on a computer) the photo card is on. */
  photoSide: "left" | "right";
  /** The photo's frame: a thin antique-gold border with a small inner margin, or a hairline. */
  frame: "gold" | "hairline";
};

export type HeadingFont = "cormorant" | "newsreader";

const STACKS: Record<HeadingFont, string> = {
  cormorant: 'var(--font-cormorant), Georgia, "Times New Roman", serif',
  newsreader: 'var(--font-newsreader), Georgia, "Times New Roman", serif',
};

export const THEME_LOOKS: Record<Theme, ThemeLook> = {
  kalyanam: {
    label: "Kalyanam",
    mood: "Traditional",
    palette: {
      page: "#FBF6EE",
      text: "#5A1E2B",
      accent: "#B8914F",
      secondary: "#2F4A3A",
      soft: "#F3E9DA",
      accentText: "#2F4A3A",
      muted: "#73404B",
      panel: "#F3E9DA",
      rule: "#E3D4B8",
    },
    family: "traditional",
    font: "cormorant",
    garland: "marigold",
    headingFont: STACKS.cormorant,
    headingStyle: "normal",
    photoSide: "left",
    frame: "gold",
  },
  jasmine: {
    label: "Jasmine",
    mood: "Traditional",
    palette: {
      page: "#FBF8F1",
      text: "#2F4A3A",
      accent: "#B8914F",
      secondary: "#5C7A66",
      soft: "#EEF1E8",
      accentText: "#4A6653",
      muted: "#4F6354",
      panel: "#EEF1E8",
      rule: "#D5DCCB",
    },
    family: "traditional",
    font: "cormorant",
    garland: "jasmine",
    headingFont: STACKS.cormorant,
    headingStyle: "normal",
    photoSide: "left",
    frame: "gold",
  },
  studio: {
    label: "Studio",
    mood: "Modern",
    palette: {
      page: "#FFFFFF",
      text: "#17141C",
      accent: "#C8A97E",
      secondary: "#6B6474",
      soft: "#F4F1EC",
      accentText: "#556B55",
      muted: "#5F5A66",
      panel: "#FFFFFF",
      rule: "#E8E8E9",
    },
    family: "modern",
    font: "newsreader",
    headingFont: STACKS.newsreader,
    headingStyle: "normal",
    photoSide: "right",
    frame: "hairline",
  },
  blush: {
    label: "Blush",
    mood: "Modern",
    palette: {
      page: "#FCF5EF",
      text: "#2F4538",
      accent: "#E9BBA3",
      secondary: "#8FA58F",
      soft: "#F7E2D6",
      accentText: "#4E6B57",
      muted: "#566B5D",
      panel: "#F7E2D6",
      rule: "#EFCDBA",
    },
    family: "modern",
    font: "newsreader",
    headingFont: STACKS.newsreader,
    headingStyle: "italic",
    photoSide: "right",
    frame: "hairline",
  },
};

export const THEME_LIST: { id: Theme; look: ThemeLook }[] = THEMES.map((id) => ({
  id,
  look: THEME_LOOKS[id],
}));

/**
 * The look for a theme. An unknown key is a bug: it throws in development and tests. In
 * production the page must not break, so it logs the key and draws the default.
 */
export function lookFor(theme: Theme): ThemeLook {
  const look = THEME_LOOKS[theme];
  if (look) return look;
  if (process.env.NODE_ENV !== "production") throw new Error(`Unknown theme "${theme}"`);
  console.error(`Unknown theme "${theme}", drawing ${DEFAULT_THEME}`);
  return THEME_LOOKS[DEFAULT_THEME];
}

/**
 * The theme to draw. Outside production, `?theme=` tries another one on a real site without
 * saving it (an unknown name throws); in production the address can't change the look.
 */
export function shownTheme(saved: string, asked: string | undefined, production: boolean): Theme {
  if (!production && asked) {
    if (!(THEMES as readonly string[]).includes(asked)) throw new Error(`Unknown theme "${asked}"`);
    return asked as Theme;
  }
  return toTheme(saved);
}
