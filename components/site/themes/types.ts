import type { ReactNode } from "react";

/**
 * One theme's artwork. Every piece is decoration: `aria-hidden`, `pointer-events: none`, drawn
 * behind the content, never over the cover photo or the names. The pieces are server-rendered
 * (nothing here is a client component), and `loadThemeArt` imports only the active theme's file.
 */
export type ThemeArt = {
  /** Shared SVG symbols the pieces reuse with `<use>`; drawn once, at the top of the page. */
  defs?: ReactNode;
  /** Behind everything in the hero band: a pattern, fans, rangoli. */
  backdrop?: ReactNode;
  /** Falling and drifting items, animated by CSS (at most 12; the last six hide on phones). */
  drift?: ReactNode;
  /** Long pieces down both sides of the hero band (hidden on phones). */
  sides?: ReactNode;
  /** Across the top of the names panel. */
  panelTop?: ReactNode;
  /** Large pieces at the panel's corners (hidden on phones). */
  corners?: ReactNode;
  /** Under the hero content (diyas, a kalash, lamps). */
  panelBottom?: ReactNode;
  /** Beside the names, left and right (hidden on phones). */
  flank?: { left: ReactNode; right: ReactNode };
  /** Around the photo, in Fill only, in the margin outside the photo's own box. */
  fillFrame?: ReactNode;
  /** The illustrated hero while there is no cover photo yet. */
  noCover: ReactNode;
  /** Between the sections. */
  divider: ReactNode;
  /** A small piece in the corner of every event card. */
  card?: ReactNode;
  /** Studio: the couple's initials in a ring; only drawn when both names have a letter. */
  monogram?: (letters: [string, string], where: "hero" | "seal") => ReactNode;
  /** In the footer band, above "Made with Make My Marriage". */
  footer: ReactNode;
};
