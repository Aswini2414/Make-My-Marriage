import Link from "next/link";
import type { PublicWebsite } from "@/modules/website/public";
import { monogramOf } from "@/modules/website/monogram";
import { lookFor } from "@/modules/website/themes";
import { todayIST } from "@/lib/dates";
import type { Theme } from "@/modules/weddings/schema";
import { cormorant, greatVibes, newsreader, playfair } from "./fonts";
import { DefsHolder } from "./art/kit";
import { MotionGuard } from "./MotionGuard";
import { ModernHero } from "./modern/Modern";
import { Sections } from "./sections";
import { FooterBand, HeroBand } from "./shell";
import type { ThemeArt } from "./themes/types";
import { themeStyle } from "./themeStyle";
import { TraditionalHero } from "./traditional/Traditional";
import { resolveWording } from "./wording";

/** "Radha & Krishna": the bride's name first, everywhere on the site. */
export const coupleNames = (wedding: { brideName: string; groomName: string }) =>
  `${wedding.brideName} & ${wedding.groomName}`;

const FONT_CLASS = {
  cormorant: cormorant.variable,
  newsreader: newsreader.variable,
  playfair: playfair.variable,
  greatVibes: greatVibes.variable,
} as const;

type Props = {
  site: PublicWebsite;
  /** The theme to draw: the wedding's, unless overridden in development. */
  theme: Theme;
  /** That theme's artwork (`await loadThemeArt(theme)`). */
  art: ThemeArt;
  /** Show the member's "not published" banner. */
  preview?: boolean;
  /** Today as YYYY-MM-DD (India), for the countdown; tests and the gallery pass a fixed day. */
  today?: string;
  /** Dev gallery: draw the decoration still, as under reduced motion. */
  still?: boolean;
};

export function WeddingSite({ site, theme, art, preview = false, today, still = false }: Props) {
  const couple = coupleNames(site.wedding);
  const look = lookFor(theme);
  const modern = look.family === "modern";
  const wording = resolveWording(site, look, today ?? todayIST());
  const letters = monogramOf(site.wedding.brideName, site.wedding.groomName);
  return (
    <div
      data-theme={theme}
      style={themeStyle(look)}
      className={`site ${still ? "motion-off" : ""} ${FONT_CLASS[look.font]} ${wording.fontClass} flex min-h-full flex-1 flex-col bg-(--site-page) text-(--site-text)`}
    >
      <MotionGuard />
      {art.defs && <DefsHolder>{art.defs}</DefsHolder>}
      {preview && (
        <p className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-plum px-4 py-2 text-center text-sm text-ivory">
          <span>Preview, not published</span>
          <Link href="/website" className="underline underline-offset-4">
            Back to Website
          </Link>
        </p>
      )}
      <HeroBand art={art}>
        {modern ? (
          <ModernHero
            site={site}
            couple={couple}
            look={look}
            wording={wording}
            art={art}
            letters={letters}
          />
        ) : (
          <TraditionalHero site={site} couple={couple} look={look} wording={wording} art={art} />
        )}
      </HeroBand>
      <Sections site={site} couple={couple} look={look} art={art} />
      <FooterBand art={art} letters={letters} />
    </div>
  );
}
