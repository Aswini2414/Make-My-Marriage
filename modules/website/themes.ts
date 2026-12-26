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

/** What kind of event a card shows: picks the icon and the medallion colours. */
export const EVENT_KINDS = [
  "haldi",
  "mehendi",
  "sangeet",
  "wedding",
  "reception",
  "church",
  "default",
] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

/** The round badge behind an event's icon. The icon must read on the background (3:1). */
export type Medallion = { bg: string; ring: string; icon: string };

/**
 * The celebration look (7I): the bands the page is drawn in, the event cards and the colours the
 * artwork uses. Decoration colours (`deco`) are never used for text.
 */
export type Celebration = {
  /** The hero band behind the names panel. `dark` themes show it around a Fit photo too. */
  hero: { from: string; via?: string; to: string; glow: string; dark: boolean };
  /** The light section bands (the tinted ones are `palette.soft`). */
  light: string;
  footer: { from: string; to: string; text: string; rule: string };
  card: {
    bg: string;
    border: string;
    /** A CSS box-shadow colour for the card's soft shadow. */
    shadow: string;
    style: "brackets" | "frame" | "sprig" | "ribbon" | "numbered" | "jewel" | "floral" | "outline";
  };
  /** A dark card for the event that has a live stream (Studio). */
  feature?: { bg: string; text: string; muted: string; border: string };
  medallions: Record<EventKind, Medallion>;
  /** Ornament colours: a is the main one, b the second, c a small accent (gold). */
  deco: { a: string; b: string; c: string };
};

export type ThemeLook = {
  label: string;
  /** The celebration look: bands, cards, medallions. */
  celebration: Celebration;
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
  /** What a Fit photo sits on: the names panel's colour, or the hero band's (dark heroes). */
  heroFit: "panel" | "hero";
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

const med = (bg: string, ring: string, icon: string): Medallion => ({ bg, ring, icon });
const BASE_MEDALLIONS: Record<EventKind, Medallion> = {
  haldi: med("#FEF3C7", "#D4AF37", "#92400E"),
  mehendi: med("#D8F3DC", "#2D6A4F", "#1E4D3B"),
  sangeet: med("#EDE9FE", "#8B6CC1", "#5B21B6"),
  wedding: med("#FFEDD5", "#D4AF37", "#9A3412"),
  reception: med("#FCE7F3", "#C95A8E", "#9D174D"),
  church: med("#E6EEF7", "#7C93AE", "#2E4F78"),
  default: med("#F1ECE2", "#B8A98A", "#5A4A2E"),
};
const medallions = (over: Partial<Record<EventKind, Medallion>> = {}) => ({
  ...BASE_MEDALLIONS,
  ...over,
});

const CELEBRATION: Record<Theme, Celebration> = {
  kalyanam: {
    hero: { from: "#6E1419", to: "#8B1E24", glow: "#F4C44E", dark: true },
    light: "#FBF6EE",
    footer: { from: "#6E1419", to: "#4A0E12", text: "#FFFDF8", rule: "#F4C44E" },
    card: { bg: "#FFFDF8", border: "#D49B27", shadow: "rgb(110 20 25 / 0.18)", style: "brackets" },
    medallions: medallions({
      haldi: med("#F4C44E", "#8B1E24", "#5A1E10"),
      mehendi: med("#244D36", "#F4C44E", "#FFFDF8"),
      sangeet: med("#8B1E24", "#F4C44E", "#FFFDF8"),
      wedding: med("#6E1419", "#F4C44E", "#F4C44E"),
      reception: med("#244D36", "#F4C44E", "#F4C44E"),
    }),
    deco: { a: "#8B1E24", b: "#D49B27", c: "#F4C44E" },
  },
  jasmine: {
    hero: { from: "#1E4D3B", to: "#2D6A4F", glow: "#D4AF37", dark: false },
    light: "#FBFBF8",
    footer: { from: "#1E4D3B", to: "#163A2C", text: "#FBFBF8", rule: "#D4AF37" },
    card: { bg: "#FFFFFF", border: "#B9D2C4", shadow: "rgb(30 77 59 / 0.12)", style: "sprig" },
    medallions: medallions(),
    deco: { a: "#2D6A4F", b: "#1E4D3B", c: "#D4AF37" },
  },
  studio: {
    hero: { from: "#0E2A2B", to: "#1E1328", glow: "#D4AF37", dark: true },
    light: "#FAF7F2",
    footer: { from: "#0E2A2B", to: "#0A1E1F", text: "#FAF7F2", rule: "#D4AF37" },
    card: { bg: "#FFFFFF", border: "#E6D9B4", shadow: "rgb(14 42 43 / 0.1)", style: "numbered" },
    feature: { bg: "#0E2A2B", text: "#FAF7F2", muted: "#D9D2C4", border: "#D4AF37" },
    medallions: medallions({
      haldi: med("#0E2A2B", "#D4AF37", "#F1D98A"),
      mehendi: med("#0E2A2B", "#D4AF37", "#F1D98A"),
      sangeet: med("#0E2A2B", "#D4AF37", "#F1D98A"),
      wedding: med("#0E2A2B", "#D4AF37", "#F1D98A"),
      reception: med("#0E2A2B", "#D4AF37", "#F1D98A"),
      church: med("#0E2A2B", "#D4AF37", "#F1D98A"),
      default: med("#0E2A2B", "#D4AF37", "#F1D98A"),
    }),
    deco: { a: "#0E2A2B", b: "#D4AF37", c: "#F1D98A" },
  },
  blush: {
    hero: { from: "#9E3B52", via: "#C25970", to: "#E88D72", glow: "#F4A28C", dark: false },
    light: "#FFF9F7",
    footer: { from: "#8E3247", to: "#9E3B52", text: "#FFF9F7", rule: "#D4AF37" },
    card: { bg: "#FFF9F7", border: "#E8B8C0", shadow: "rgb(158 59 82 / 0.14)", style: "ribbon" },
    medallions: medallions({
      haldi: med("#FDF0D5", "#D4AF37", "#8A5A0C"),
      mehendi: med("#E3EFE6", "#6FA382", "#2E6B46"),
      sangeet: med("#FCE4EC", "#C25970", "#9E3B52"),
      wedding: med("#FDE8E1", "#E88D72", "#A8321F"),
      reception: med("#F3E8F5", "#B482BE", "#6E3B78"),
    }),
    deco: { a: "#C25970", b: "#F4A28C", c: "#D4AF37" },
  },
  gopuram: {
    hero: { from: "#5A1E2B", to: "#3E111C", glow: "#E8A33D", dark: true },
    light: "#FFF9EF",
    footer: { from: "#5A1E2B", to: "#3E111C", text: "#FBF3E6", rule: "#B8914F" },
    card: { bg: "#FFFBF3", border: "#B8914F", shadow: "rgb(90 30 43 / 0.16)", style: "frame" },
    medallions: medallions({
      wedding: med("#5A1E2B", "#B8914F", "#F1D98A"),
      reception: med("#FBE9D3", "#B8914F", "#7A2E3E"),
    }),
    deco: { a: "#5A1E2B", b: "#B8914F", c: "#E8A33D" },
  },
  mayuri: {
    hero: { from: "#0F6B6B", to: "#1F7A4D", glow: "#C8A24A", dark: true },
    light: "#FFF9EE",
    footer: { from: "#0F4F4F", to: "#0B3B3B", text: "#FFF9EE", rule: "#C8A24A" },
    card: { bg: "#FFFFFF", border: "#C8A24A", shadow: "rgb(15 79 79 / 0.14)", style: "jewel" },
    medallions: medallions({
      wedding: med("#0F4F4F", "#C8A24A", "#F1D98A"),
      sangeet: med("#F8E3EE", "#A12B6A", "#7C1D50"),
      reception: med("#F8E3EE", "#A12B6A", "#7C1D50"),
    }),
    deco: { a: "#0F6B6B", b: "#A12B6A", c: "#C8A24A" },
  },
  pushpa: {
    hero: { from: "#F2B65A", via: "#F0A27A", to: "#E58A9B", glow: "#FFF1D0", dark: false },
    light: "#FFFBF3",
    footer: { from: "#3F6B4A", to: "#2F4A36", text: "#FFFBF3", rule: "#E8A33D" },
    card: { bg: "#FFFFFF", border: "#F0D9B0", shadow: "rgb(138 59 75 / 0.12)", style: "floral" },
    medallions: medallions({
      wedding: med("#FBE0E5", "#D97A8B", "#8A3B4B"),
      default: med("#FBEDE0", "#E8A33D", "#7A4B0A"),
    }),
    deco: { a: "#3F6B4A", b: "#D97A8B", c: "#E8A33D" },
  },
  grace: {
    hero: { from: "#8FA58F", to: "#7C93AE", glow: "#FBF8F1", dark: false },
    light: "#FBF8F1",
    footer: { from: "#4E6B8A", to: "#3E566F", text: "#FBF8F1", rule: "#C8A97E" },
    card: { bg: "#FFFFFF", border: "#D9DDD0", shadow: "rgb(78 107 138 / 0.14)", style: "outline" },
    medallions: medallions({
      wedding: med("#E6EEF7", "#7C93AE", "#2E4F78"),
      church: med("#E6EEF7", "#7C93AE", "#2E4F78"),
      default: med("#EDF0E9", "#8FA58F", "#3F5F46"),
    }),
    deco: { a: "#5C7A62", b: "#7C93AE", c: "#C8A97E" },
  },
  linen: {
    hero: { from: "#EFE4D3", to: "#E7D6BE", glow: "#FFFFFF", dark: false },
    light: "#F7F2EA",
    footer: { from: "#8A4B2D", to: "#9A5536", text: "#FFF8F0", rule: "#F0D9C4" },
    card: { bg: "#FBF8F2", border: "#E2D9CB", shadow: "rgb(43 43 43 / 0.08)", style: "outline" },
    medallions: medallions({
      haldi: med("#F6EBD0", "#B5714F", "#7A4B22"),
      mehendi: med("#E4EADB", "#8A9A74", "#4A5A38"),
      sangeet: med("#EFE4EC", "#A07A9A", "#5E3F5A"),
      wedding: med("#F4E3D6", "#B5714F", "#8A4B2D"),
      reception: med("#F4E3D6", "#B5714F", "#8A4B2D"),
      default: med("#EFE8DC", "#B5714F", "#6A3C20"),
    }),
    deco: { a: "#B5714F", b: "#8A4B2D", c: "#E2C5A8" },
  },
};

export const THEME_LOOKS: Record<Theme, ThemeLook> = {
  kalyanam: {
    label: "Kalyanam",
    category: "traditional",
    palette: {
      page: "#FFFDF8",
      text: "#6E1419",
      accent: "#D49B27",
      secondary: "#244D36",
      soft: "#F3E6CC",
      accentText: "#244D36",
      muted: "#6B3B3B",
      panel: "#FFFDF8",
      rule: "#E3D4B8",
    },
    celebration: CELEBRATION.kalyanam,
    heroFit: "hero",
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
      page: "#FBFBF8",
      text: "#162920",
      accent: "#D4AF37",
      secondary: "#2D6A4F",
      soft: "#EDF4F0",
      accentText: "#1E4D3B",
      muted: "#3F5A4B",
      panel: "#FBFBF8",
      rule: "#CFE0D6",
    },
    celebration: CELEBRATION.jasmine,
    heroFit: "panel",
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
      page: "#FAF7F2",
      text: "#17141C",
      accent: "#D4AF37",
      secondary: "#0E2A2B",
      soft: "#F9EFF2",
      accentText: "#0E5C4A",
      muted: "#5A5460",
      panel: "#FAF7F2",
      rule: "#E8DDE0",
    },
    celebration: CELEBRATION.studio,
    heroFit: "hero",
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
      page: "#FFF9F7",
      text: "#2B1F24",
      accent: "#D4AF37",
      secondary: "#F4A28C",
      soft: "#FBE4E0",
      accentText: "#9E3B52",
      muted: "#5E4A50",
      panel: "#FFF9F7",
      rule: "#EFCDBA",
    },
    celebration: CELEBRATION.blush,
    heroFit: "panel",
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
      page: "#FBF3E6",
      text: "#5A1E2B",
      accent: "#B8914F",
      secondary: "#7A2E3E",
      soft: "#F4E7DA",
      accentText: "#6E4E10",
      muted: "#6E3B46",
      panel: "#FBF3E6",
      rule: "#E3D4B8",
    },
    celebration: CELEBRATION.gopuram,
    heroFit: "hero",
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
      secondary: "#A12B6A",
      soft: "#E5F0EA",
      accentText: "#8A2058",
      muted: "#3C5F5F",
      panel: "#FFF9EE",
      rule: "#E0D2A8",
    },
    celebration: CELEBRATION.mayuri,
    heroFit: "hero",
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
      panel: "#FFFBF3",
      rule: "#F0D9B0",
    },
    celebration: CELEBRATION.pushpa,
    heroFit: "panel",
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
      secondary: "#5C7A62",
      soft: "#EDF0E9",
      accentText: "#3F5F85",
      muted: "#4F5D6B",
      panel: "#FBF8F1",
      rule: "#D9DDD0",
    },
    celebration: CELEBRATION.grace,
    heroFit: "panel",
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
    celebration: CELEBRATION.linen,
    heroFit: "panel",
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

/** A text (or icon) colour and the surface it is drawn on, with the contrast it must reach. */
export type Surface = { name: string; fg: string; bg: string; min: number };

/**
 * Every text and icon colour of a theme with the surface it sits on. The theme tests check them
 * all, so a palette change can't leave unreadable text. Decoration colours are not in the list:
 * they never carry text.
 */
export function surfacesFor(look: ThemeLook): Surface[] {
  const { palette: p, celebration: c } = look;
  const out: Surface[] = [];
  const text = (where: string, bg: string) => {
    out.push({ name: `text on ${where}`, fg: p.text, bg, min: 4.5 });
    out.push({ name: `muted on ${where}`, fg: p.muted, bg, min: 4.5 });
    out.push({ name: `accent text on ${where}`, fg: p.accentText, bg, min: 4.5 });
  };
  text("the names panel", p.page);
  text("the tinted band", p.soft);
  text("the light band", c.light);
  text("a card", c.card.bg);
  // The live badge and the play button: panel-coloured text on a text-coloured fill.
  out.push({ name: "badge", fg: p.page, bg: p.text, min: 4.5 });
  out.push({ name: "footer text (start)", fg: c.footer.text, bg: c.footer.from, min: 4.5 });
  out.push({ name: "footer text (end)", fg: c.footer.text, bg: c.footer.to, min: 4.5 });
  if (c.feature) {
    out.push({ name: "feature card text", fg: c.feature.text, bg: c.feature.bg, min: 4.5 });
    out.push({ name: "feature card muted", fg: c.feature.muted, bg: c.feature.bg, min: 4.5 });
  }
  for (const kind of EVENT_KINDS) {
    const m = c.medallions[kind];
    out.push({ name: `${kind} icon`, fg: m.icon, bg: m.bg, min: 3 });
  }
  return out;
}
