import { THEMES, type Theme } from "@/modules/weddings/schema";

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
};

export type ThemeLook = {
  label: string;
  /** Shown under the name on the theme tile. */
  mood: "Traditional" | "Modern";
  palette: ThemePalette;
  /** A CSS font-family stack. The font files are loaded by the page that uses it. */
  headingFont: string;
  headingStyle: "normal" | "italic";
  /** Studio sets its names in spaced capitals. */
  uppercaseHeadings: boolean;
};

const CORMORANT = 'var(--font-cormorant), Georgia, "Times New Roman", serif';
const INSTRUMENT = 'var(--font-instrument-serif), Georgia, "Times New Roman", serif';
const INTER = "var(--font-inter), ui-sans-serif, system-ui, sans-serif";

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
    },
    headingFont: CORMORANT,
    headingStyle: "normal",
    uppercaseHeadings: false,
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
    },
    headingFont: INSTRUMENT,
    headingStyle: "normal",
    uppercaseHeadings: false,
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
    },
    headingFont: INTER,
    headingStyle: "normal",
    uppercaseHeadings: true,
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
    },
    headingFont: CORMORANT,
    headingStyle: "italic",
    uppercaseHeadings: false,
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
