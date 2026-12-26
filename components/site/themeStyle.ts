import type { CSSProperties } from "react";
import { coverFrameVars } from "@/modules/website/cover";
import { FLOWER_COLOURS, type ThemeLook } from "@/modules/website/themes";

/** A theme's palette and fonts as the CSS variables the public site (and its previews) read. */
export function themeStyle(look: ThemeLook): CSSProperties {
  const { palette, headingFont, headingStyle, celebration: c } = look;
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
    "--site-light": c.light,
    "--site-hero-from": c.hero.from,
    "--site-hero-via": c.hero.via ?? c.hero.from,
    "--site-hero-to": c.hero.to,
    "--site-hero-glow": c.hero.glow,
    "--site-footer-from": c.footer.from,
    "--site-footer-to": c.footer.to,
    "--site-footer-text": c.footer.text,
    "--site-footer-rule": c.footer.rule,
    "--site-card-bg": c.card.bg,
    "--site-card-border": c.card.border,
    "--site-card-shadow": c.card.shadow,
    "--site-deco-a": c.deco.a,
    "--site-deco-b": c.deco.b,
    "--site-deco-c": c.deco.c,
    "--site-fit-bg": look.heroFit === "hero" ? c.hero.from : palette.page,
    "--site-marigold": FLOWER_COLOURS.marigold,
    "--site-jasmine": FLOWER_COLOURS.jasmine,
    ...coverFrameVars(look.family),
    fontStyle: headingStyle,
  } as CSSProperties;
}
