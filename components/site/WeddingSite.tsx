import Link from "next/link";
import type { CSSProperties } from "react";
import type { PublicWebsite } from "@/modules/website/public";
import {
  FLOWER_COLOURS,
  type HeadingFont,
  lookFor,
  type ThemeLook,
} from "@/modules/website/themes";
import type { Theme } from "@/modules/weddings/schema";
import { coverFrameVars } from "@/modules/website/cover";
import { cormorant, newsreader } from "./fonts";
import { Modern } from "./modern/Modern";
import { Traditional } from "./traditional/Traditional";

/** "Radha & Krishna": the bride's name first, everywhere on the site. */
export const coupleNames = (wedding: { brideName: string; groomName: string }) =>
  `${wedding.brideName} & ${wedding.groomName}`;

const FONT_CLASS: Record<HeadingFont, string> = {
  cormorant: cormorant.variable,
  newsreader: newsreader.variable,
};

function themeStyle(look: ThemeLook): CSSProperties {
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
    "--site-marigold": FLOWER_COLOURS.marigold,
    "--site-jasmine": FLOWER_COLOURS.jasmine,
    ...coverFrameVars(look.family),
    fontStyle: headingStyle,
  } as CSSProperties;
}

type Props = {
  site: PublicWebsite;
  /** The theme to draw: the wedding's, unless overridden in development. */
  theme: Theme;
  /** Show the member's "not published" banner. */
  preview?: boolean;
};

export function WeddingSite({ site, theme, preview = false }: Props) {
  const couple = coupleNames(site.wedding);
  const look = lookFor(theme);
  const modern = look.family === "modern";
  return (
    <div
      data-theme={theme}
      style={themeStyle(look)}
      className={`site ${FONT_CLASS[look.font]} flex min-h-full flex-1 flex-col bg-(--site-page) text-(--site-text)`}
    >
      {preview && (
        <p className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-plum px-4 py-2 text-center text-sm text-ivory">
          <span>Preview, not published</span>
          <Link href="/website" className="underline underline-offset-4">
            Back to Website
          </Link>
        </p>
      )}
      {modern ? (
        <Modern site={site} couple={couple} />
      ) : (
        <Traditional site={site} couple={couple} garland={look.garland ?? "marigold"} />
      )}
      <footer
        className={`mt-auto border-t px-6 py-8 text-center text-xs text-(--site-muted) md:py-12 ${
          modern ? "border-(--site-rule)" : "border-(--site-accent)/25"
        }`}
      >
        Made with Make My Marriage
      </footer>
    </div>
  );
}
