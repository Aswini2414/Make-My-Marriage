import Link from "next/link";
import type { PublicWebsite } from "@/modules/website/public";
import { lookFor } from "@/modules/website/themes";
import { todayIST } from "@/lib/dates";
import type { Theme } from "@/modules/weddings/schema";
import { cormorant, greatVibes, newsreader, playfair } from "./fonts";
import { Modern } from "./modern/Modern";
import { themeStyle } from "./themeStyle";
import { Traditional } from "./traditional/Traditional";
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
  /** Show the member's "not published" banner. */
  preview?: boolean;
  /** Today as YYYY-MM-DD (India), for the countdown; tests and the gallery pass a fixed day. */
  today?: string;
};

export function WeddingSite({ site, theme, preview = false, today }: Props) {
  const couple = coupleNames(site.wedding);
  const look = lookFor(theme);
  const modern = look.family === "modern";
  const wording = resolveWording(site, look, today ?? todayIST());
  return (
    <div
      data-theme={theme}
      style={themeStyle(look)}
      className={`site ${FONT_CLASS[look.font]} ${wording.fontClass} flex min-h-full flex-1 flex-col bg-(--site-page) text-(--site-text)`}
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
        <Modern site={site} couple={couple} theme={theme} look={look} wording={wording} />
      ) : (
        <Traditional site={site} couple={couple} theme={theme} look={look} wording={wording} />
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
