import { framingFromFields, storedFit } from "@/modules/website/cover";
import type { ThemeLook } from "@/modules/website/themes";
import type { PublicWebsite } from "@/modules/website/public";
import { formatDate } from "@/lib/dates";
import { KeyboardArrowDownIcon } from "@/components/icons";
import { FitHero } from "../FitHero";
import type { HeroSlots } from "../wording";
import { CoverPhoto, headingClass, ScrollCue } from "../parts";
import type { ThemeArt } from "../themes/types";
import {
  BlessingLine,
  CountdownLine,
  HostsLine,
  SecondaryNames,
  SymbolSlot,
  type Wording,
} from "../wording";

// The traditional layout's hero (Kalyanam, Jasmine, Gopuram, Mayuri, Pushpa, Grace): drawn inside
// the names panel of the hero band. The band, the panel and the artwork around it are in
// shell.tsx and the theme's art; the hero's own logic (Fill, Fit, no photo) is unchanged.

type Props = {
  site: PublicWebsite;
  couple: string;
  look: ThemeLook;
  wording: Wording;
  art: ThemeArt;
};

const chevron = <KeyboardArrowDownIcon className="text-xl" />;

/** The room the theme's top ornament takes at the top of the panel. */
const TOP = "pt-16 md:pt-24";

/** The names, with the theme's flanking pieces (nadaswaram and thavil) on computers. */
function NamesBlock({
  couple,
  wording,
  art,
  className = "",
}: {
  couple: string;
  wording: Wording;
  art: ThemeArt;
  className?: string;
}) {
  const names = (
    <div className="flex min-w-0 flex-col items-center gap-2">
      <BlessingLine wording={wording} className="text-(--site-muted)" />
      <h1 className={`${headingClass} text-5xl sm:text-7xl`}>{couple}</h1>
      <SecondaryNames wording={wording} className="text-(--site-muted)" />
      <HostsLine wording={wording} className="text-(--site-muted)" />
    </div>
  );
  if (!art.flank) return <div className={className}>{names}</div>;
  return (
    <div className={`flex items-center justify-center gap-6 ${className}`}>
      <div aria-hidden="true" className="max-md:hidden">
        {art.flank.left}
      </div>
      {names}
      <div aria-hidden="true" className="max-md:hidden">
        {art.flank.right}
      </div>
    </div>
  );
}

export function TraditionalHero({ site, couple, look, wording, art }: Props) {
  const { coverUrl, weddingDate } = site.wedding;
  const date = formatDate(weddingDate);
  const symbol = <SymbolSlot wording={wording} look={look} />;
  const hasSymbol = !!wording.symbol || look.ornaments?.crown === "gopuram";
  if (!coverUrl) {
    return (
      <div className={`site-fade flex flex-col items-center gap-6 px-6 pb-10 text-center ${TOP}`}>
        <div className="w-full max-w-md">{art.noCover}</div>
        <SymbolSlot wording={wording} look={look} crown={false} />
        <NamesBlock couple={couple} wording={wording} art={art} />
        <div className="flex flex-col items-center gap-1">
          <p className="text-lg text-(--site-muted)">{date}</p>
          <CountdownLine wording={wording} className="text-(--site-accent-text)" />
        </div>
        <ScrollCue className="flex flex-col items-center gap-1 text-(--site-muted)">
          {chevron}
        </ScrollCue>
      </div>
    );
  }
  if (storedFit(site.wedding.coverFit) === "fit") {
    // The whole photo, with nothing on it: the names and date sit beside or below it.
    const slots: HeroSlots = {
      symbol: hasSymbol ? symbol : null,
      blessing: <BlessingLine wording={wording} className="text-(--site-muted)" />,
      mid: (
        <>
          <SecondaryNames wording={wording} className="text-(--site-muted)" />
          <HostsLine wording={wording} className="text-(--site-muted)" />
        </>
      ),
      countdown: <CountdownLine wording={wording} className="text-(--site-accent-text)" />,
    };
    return (
      <div className={TOP}>
        <FitHero src={coverUrl} couple={couple} date={date} look={look} slots={slots} />
      </div>
    );
  }
  // In Fill the names sit on the photo, so the symbol sits above it, on the panel colour.
  const shape = SHAPE[look.fillShape];
  return (
    <div className={`relative flex flex-col ${shape.outer} ${TOP}`}>
      {hasSymbol && (
        <div data-symbol-strip className="px-6 pb-4 text-center">
          {symbol}
        </div>
      )}
      <div className="relative p-3 sm:p-5">
        {art.fillFrame}
        <div
          data-fill-shape={look.fillShape}
          style={shape.radius ? { borderRadius: shape.radius } : undefined}
          // The text on the photo is light in every theme, over a deep wash of the theme's text colour
          // (80% or more where the text is, so it passes AA even over a white photo).
          className={`relative flex aspect-(--cover-phone) flex-col justify-end overflow-hidden rounded-lg bg-(--site-text) text-(--site-page) sm:aspect-(--cover-desktop) sm:min-h-[min(560px,92svh)] lg:max-h-[max(92svh,640px)] ${shape.inner}`}
        >
          <CoverPhoto src={coverUrl} couple={couple} framing={framingFromFields(site.wedding)} />
          <div className="absolute inset-0 bg-linear-to-t from-(--site-text)/90 via-(--site-text)/80 via-55% to-(--site-text)/20" />
          <div className="pointer-events-none absolute inset-3 border border-(--site-accent)/60 sm:inset-6" />
          <div className="pointer-events-none absolute inset-5 border border-(--site-accent)/30 sm:inset-8" />
          <div className="site-fade relative flex flex-col items-center px-8 pt-24 pb-14 text-center [text-shadow:0_1px_12px_rgb(0_0_0/0.35)]">
            <BlessingLine wording={wording} className="mb-3" />
            <h1 className={`${headingClass} text-5xl sm:text-7xl`}>{couple}</h1>
            <SecondaryNames wording={wording} className="mt-2" />
            <HostsLine wording={wording} className="mt-2" />
            <p className="mt-4 text-lg">{date}</p>
            <CountdownLine wording={wording} className="mt-1" />
            <ScrollCue className="mt-10 flex flex-col items-center gap-1">{chevron}</ScrollCue>
          </div>
        </div>
      </div>
    </div>
  );
}

// The photo's shape in Fill. Arch, floral arch and window round the top only, so the names (at the
// bottom) are never clipped; Fit never uses them.
const SHAPE: Record<ThemeLook["fillShape"], { outer: string; inner: string; radius?: string }> = {
  none: { outer: "", inner: "" },
  arch: {
    outer: "px-3 sm:px-8",
    inner: "mx-auto w-full max-w-5xl",
    radius: "50% 50% 0 0 / 22% 22% 0 0",
  },
  floralArch: {
    outer: "px-3 sm:px-8",
    inner: "mx-auto w-full max-w-5xl",
    radius: "50% 50% 0 0 / 26% 26% 0 0",
  },
  window: { outer: "px-3 sm:px-8", inner: "mx-auto w-full max-w-2xl", radius: "999px 999px 0 0" },
};
