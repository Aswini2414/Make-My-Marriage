import { DEFAULT_THEME, THEMES, type Theme, toTheme } from "@/modules/weddings/schema";
import type { SiteFamily } from "./cover";
import type { Symbol_ } from "./symbols";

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
  /** The picker's filter chip and the label under the name on the theme tile. */
  category: ThemeCategory;
  palette: ThemePalette;
  /** Which page layout draws the theme. The public page reads this, never a theme name. */
  family: SiteFamily;
  /** Which heading font the theme loads. */
  font: HeadingFont;
  /** The traditional layout's garland (traditional themes only; marigold when left out). */
  garland?: "marigold" | "jasmine";
  /** Small decorations by id (components/site/art/registry.tsx). Missing means the default. */
  ornaments?: Ornaments;
  /** The symbol drawn above the names while the couple has not chosen one. */
  defaultSymbol: Symbol_;
  /** Symbols this theme never draws (and its picker never offers). */
  excludedSymbols: readonly Symbol_[];
  /** The shape the photo is clipped to in Fill. Fit never clips. */
  fillShape: "none" | "arch" | "floralArch" | "window";
  /** Section titles (events, gallery): the heading font, unless the theme says otherwise. */
  sectionFont?: string;
  /** Draws the hero text inside a thin bordered card (Linen). */
  cardFrame?: boolean;
  /** Body text font stack. */
  bodyFont: string;
  /** A CSS font-family stack, made from `font`. The font files are loaded by the page. */
  headingFont: string;
  headingStyle: "normal" | "italic";
  /** Which side of the split hero (a portrait photo on a computer) the photo card is on. */
  photoSide: "left" | "right";
  /** The photo's frame: a thin antique-gold border with a small inner margin, or a hairline. */
  frame: "gold" | "hairline";
};

export const CATEGORIES = ["traditional", "floral", "christian", "modern", "simple"] as const;
export type ThemeCategory = (typeof CATEGORIES)[number];
export const CATEGORY_LABELS: Record<ThemeCategory, string> = {
  traditional: "Traditional",
  floral: "Floral",
  christian: "Christian",
  modern: "Modern",
  simple: "Simple",
};

/** The ornaments a theme draws: ids for components/site/art/registry.tsx. */
export type Ornaments = {
  /** Across the top of the hero. */
  top?: "garland-marigold" | "garland-jasmine" | "kolam" | "peacock" | "watercolour" | "olive";
  /** Between sections. */
  divider?: "lotus" | "diya" | "jewel" | "garland" | "olive" | "none";
  /** Over the names or above the hero. */
  crown?: "gopuram" | "none";
};

export type HeadingFont = "cormorant" | "newsreader" | "playfair" | "greatVibes";

const STACKS: Record<HeadingFont, string> = {
  cormorant: 'var(--font-cormorant), Georgia, "Times New Roman", serif',
  newsreader: 'var(--font-newsreader), Georgia, "Times New Roman", serif',
  playfair: 'var(--font-playfair), Georgia, "Times New Roman", serif',
  greatVibes: 'var(--font-great-vibes), "Brush Script MT", cursive',
};
const BODY = "var(--font-inter), system-ui, sans-serif";

export const THEME_LOOKS: Record<Theme, ThemeLook> = {
  kalyanam: {
    label: "Kalyanam",
    category: "traditional",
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
    defaultSymbol: "ganesha",
    excludedSymbols: [],
    fillShape: "none",
    bodyFont: BODY,
  },
  jasmine: {
    label: "Jasmine",
    category: "traditional",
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
    defaultSymbol: "ganesha",
    excludedSymbols: [],
    fillShape: "none",
    bodyFont: BODY,
  },
  studio: {
    label: "Studio",
    category: "modern",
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
    defaultSymbol: "none",
    excludedSymbols: [],
    fillShape: "none",
    bodyFont: BODY,
  },
  blush: {
    label: "Blush",
    category: "modern",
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
    defaultSymbol: "none",
    excludedSymbols: [],
    fillShape: "none",
    bodyFont: BODY,
  },
  gopuram: {
    label: "Gopuram",
    category: "traditional",
    palette: {
      page: "#FBF6EE",
      text: "#5A1E2B",
      accent: "#B8914F",
      secondary: "#7A2E3E",
      soft: "#F4E7DA",
      accentText: "#7A5A17",
      muted: "#6E3B46",
      panel: "#F4E7DA",
      rule: "#E3D4B8",
    },
    family: "traditional",
    font: "cormorant",
    headingFont: STACKS.cormorant,
    headingStyle: "normal",
    photoSide: "left",
    frame: "gold",
    garland: "marigold",
    ornaments: { top: "kolam", divider: "diya", crown: "gopuram" },
    defaultSymbol: "ganesha",
    excludedSymbols: [],
    fillShape: "arch",
    bodyFont: BODY,
  },
  mayuri: {
    label: "Mayuri",
    category: "traditional",
    palette: {
      page: "#FFF9EE",
      text: "#0F4F4F",
      accent: "#C8A24A",
      secondary: "#1F7A4D",
      soft: "#E5F0EA",
      accentText: "#A12B6A",
      muted: "#3C5F5F",
      panel: "#E5F0EA",
      rule: "#E0D2A8",
    },
    family: "traditional",
    font: "playfair",
    headingFont: STACKS.playfair,
    headingStyle: "normal",
    photoSide: "right",
    frame: "gold",
    garland: "marigold",
    ornaments: { top: "peacock", divider: "jewel", crown: "none" },
    defaultSymbol: "ganesha",
    excludedSymbols: [],
    fillShape: "none",
    bodyFont: BODY,
  },
  pushpa: {
    label: "Pushpa",
    category: "floral",
    palette: {
      page: "#FFFBF3",
      text: "#2F4A36",
      accent: "#E8A33D",
      secondary: "#D97A8B",
      soft: "#FBEDE0",
      accentText: "#8A3B4B",
      muted: "#4F5E4D",
      panel: "#FBEDE0",
      rule: "#F0D9B0",
    },
    family: "traditional",
    font: "greatVibes",
    headingFont: STACKS.greatVibes,
    headingStyle: "normal",
    photoSide: "left",
    frame: "hairline",
    garland: "marigold",
    ornaments: { top: "watercolour", divider: "garland", crown: "none" },
    defaultSymbol: "ganesha",
    excludedSymbols: [],
    fillShape: "floralArch",
    sectionFont: BODY,
    bodyFont: BODY,
  },
  grace: {
    label: "Grace",
    category: "christian",
    palette: {
      page: "#FBF8F1",
      text: "#2E4056",
      accent: "#C8A97E",
      secondary: "#8FA58F",
      soft: "#EDF0E9",
      accentText: "#47658A",
      muted: "#51606E",
      panel: "#EDF0E9",
      rule: "#D9DDD0",
    },
    family: "traditional",
    font: "cormorant",
    headingFont: STACKS.cormorant,
    headingStyle: "normal",
    photoSide: "left",
    frame: "hairline",
    garland: "jasmine",
    ornaments: { top: "olive", divider: "olive", crown: "none" },
    defaultSymbol: "cross",
    excludedSymbols: ["ganesha"],
    fillShape: "window",
    bodyFont: BODY,
  },
  linen: {
    label: "Linen",
    category: "simple",
    palette: {
      page: "#F7F2EA",
      text: "#2B2B2B",
      accent: "#B5714F",
      secondary: "#6B6B6B",
      soft: "#EFE8DC",
      accentText: "#8A4B2D",
      muted: "#55504A",
      panel: "#F7F2EA",
      rule: "#E2D9CB",
    },
    family: "modern",
    font: "newsreader",
    headingFont: STACKS.newsreader,
    headingStyle: "normal",
    photoSide: "right",
    frame: "hairline",
    ornaments: { divider: "none", crown: "none" },
    cardFrame: true,
    defaultSymbol: "none",
    excludedSymbols: [],
    fillShape: "none",
    bodyFont: BODY,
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
