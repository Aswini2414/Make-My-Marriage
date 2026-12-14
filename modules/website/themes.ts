import { THEMES, type Theme, toTheme } from "@/modules/weddings/schema";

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
};

/** The garlands' flowers: the same in both themes that have one, as the design draws them. */
export const FLOWER_COLOURS = { marigold: "#E69F28", jasmine: "#FFFDF6" } as const;

export type ThemeLook = {
  label: string;
  /** Shown under the name on the theme tile. */
  mood: "Traditional" | "Modern";
  palette: ThemePalette;
  /** A CSS font-family stack. The font files are loaded by the page that uses it. */
  headingFont: string;
  headingStyle: "normal" | "italic";
};

const CORMORANT = 'var(--font-cormorant), Georgia, "Times New Roman", serif';
const NEWSREADER = 'var(--font-newsreader), Georgia, "Times New Roman", serif';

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
    },
    headingFont: CORMORANT,
    headingStyle: "normal",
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
    },
    headingFont: CORMORANT,
    headingStyle: "normal",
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
    },
    headingFont: NEWSREADER,
    headingStyle: "normal",
  },
  blush: {
    label: "Blush",
    mood: "Modern",
    palette: {
      page: "#FBF3EE",
      text: "#3B3030",
      accent: "#8FA58F",
      secondary: "#F2D4C4",
      soft: "#F6E3D8",
      accentText: "#4F6650",
      muted: "#655353",
    },
    headingFont: NEWSREADER,
    headingStyle: "normal",
  },
};

export const THEME_LIST: { id: Theme; look: ThemeLook }[] = THEMES.map((id) => ({
  id,
  look: THEME_LOOKS[id],
}));

/** The look for a theme name, with an unknown name read as the default, like the server does. */
export function lookFor(theme: string): ThemeLook {
  return THEME_LOOKS[theme as Theme] ?? THEME_LOOKS.kalyanam;
}

/**
 * The theme to draw. Outside production, `?theme=` tries another one on a real site without
 * saving it; in production the address can't change the look.
 */
export function shownTheme(saved: string, asked: string | undefined, production: boolean): Theme {
  if (!production && asked && (THEMES as readonly string[]).includes(asked)) return asked as Theme;
  return toTheme(saved);
}
