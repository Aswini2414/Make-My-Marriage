import type { CSSProperties } from "react";
import { coverFrameVars } from "@/modules/website/cover";
import { FLOWER_COLOURS, type ThemeLook } from "@/modules/website/themes";

/** A theme's palette and fonts as the CSS variables the public site (and its previews) read. */
export function themeStyle(look: ThemeLook): CSSProperties {
  const { palette, headingFont, headingStyle } = look;
  return {
    "--site-page": palette.page,
    "--site-text": palette.text,
    "--site-accent": palette.accent,
    "--site-secondary": palette.secondary,
    "--site-soft": palette.soft,
    "--site-accent-text": palette.accentText,
    "--site-muted": palette.muted,
    "--site-panel": palette.panel,
    "--site-rule": palette.rule,
    "--site-heading": headingFont,
    "--site-section": look.sectionFont ?? headingFont,
    fontFamily: look.bodyFont,
    "--site-marigold": FLOWER_COLOURS.marigold,
    "--site-jasmine": FLOWER_COLOURS.jasmine,
    ...coverFrameVars(look.family),
    fontStyle: headingStyle,
  } as CSSProperties;
}
