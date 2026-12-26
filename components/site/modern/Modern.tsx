import { framingFromFields, storedFit } from "@/modules/website/cover";
import type { ThemeLook } from "@/modules/website/themes";
import type { PublicWebsite } from "@/modules/website/public";
import { formatDate } from "@/lib/dates";
import { ArrowDownwardIcon } from "@/components/icons";
import type { ThemeArt } from "../themes/types";
import { FitHero } from "../FitHero";
import { OliveBranch } from "../art/Ornaments";
import { CoverPhoto, headingClass, ScrollCue } from "../parts";
import {
  BlessingLine,
  CountdownLine,
  HostsLine,
  SecondaryNames,
  SymbolSlot,
  type HeroSlots,
  type Wording,
} from "../wording";

// The modern layout (Studio, Blush, Linen): an editorial split hero with line drawings, events as
// divided rows.

type Props = {
  site: PublicWebsite;
  couple: string;
  look: ThemeLook;
  wording: Wording;
  art: ThemeArt;
  letters: [string, string] | null;
};

// Linen draws its hero text inside a thin bordered card.
const framed = (look: ThemeLook) =>
  look.cardFrame ? "m-3 border border-(--site-rule) sm:m-6" : "";

/** The room the theme's top ornament takes at the top of the panel. */
const TOP = "pt-16 md:pt-24";

export function ModernHero({ site, couple, look, wording, art, letters }: Props) {
  const { coverUrl, weddingDate, brideName, groomName } = site.wedding;
  // A very long word (16 letters, say) takes a smaller size rather than splitting.
  const longWord = `${brideName} ${groomName}`.split(" ").some((word) => word.length > 13);
  const nameSize = longWord
    ? "text-3xl lg:text-[length:clamp(2rem,12cqw,3.5rem)]"
    : "text-4xl lg:text-[length:clamp(2.25rem,15cqw,4.5rem)]";
  const frameClass = framed(look);
  if (coverUrl && storedFit(site.wedding.coverFit) === "fit") {
    // The whole photo, laid out by FitHero; the names are never on it.
    const slots: HeroSlots = {
      symbol: wording.symbol ? (
        <SymbolSlot wording={wording} look={look} />
      ) : letters && art.monogram ? (
        art.monogram(letters, "hero")
      ) : null,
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
      <div className={`${frameClass} ${TOP}`}>
        <FitHero
          src={coverUrl}
          couple={couple}
          date={formatDate(weddingDate)}
          look={look}
          slots={slots}
        />
      </div>
    );
  }
  const text = (
    <div className="site-fade flex flex-col gap-4 p-6 sm:px-12 lg:col-span-5 lg:col-start-1 lg:row-start-1 lg:justify-between lg:gap-8 lg:p-16">
      <div className="flex items-center justify-between gap-4">
        <p className="text-[11px] font-semibold tracking-widest text-(--site-accent-text)">
          {formatDate(weddingDate)}
        </p>
        <OliveBranch className="h-5 w-10 lg:hidden" />
      </div>
      {/* The names are sized from this column, so a long first name stays whole. */}
      <div className="@container flex flex-col gap-6">
        {wording.symbol ? (
          <SymbolSlot wording={wording} look={look} />
        ) : letters && art.monogram ? (
          art.monogram(letters, "hero")
        ) : (
          <OliveBranch className="hidden lg:block" />
        )}
        <div className="flex flex-col gap-3">
          <BlessingLine wording={wording} className="text-(--site-muted)" />
          <h1 className={`${headingClass} leading-[1.05] tracking-tight ${nameSize}`}>
            {brideName} &amp;
            <br className="hidden lg:inline" /> {groomName}
          </h1>
          <SecondaryNames wording={wording} className="text-(--site-muted)" />
          <HostsLine wording={wording} className="text-(--site-muted)" />
          <CountdownLine wording={wording} className="text-(--site-accent-text)" />
        </div>
      </div>
      {/* Holds the names in the middle of the column on desktop. */}
      <span aria-hidden="true" className="hidden lg:block" />
    </div>
  );
  const photo = (
    <div className="relative aspect-(--cover-phone) sm:aspect-(--cover-desktop) lg:col-span-7 lg:col-start-6 lg:row-span-2 lg:row-start-1 lg:aspect-auto">
      {coverUrl ? (
        <CoverPhoto src={coverUrl} couple={couple} framing={framingFromFields(site.wedding)} />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-(--site-panel) p-8">
          <div className="w-full max-w-lg">{art.noCover}</div>
        </div>
      )}
    </div>
  );
  return (
    // Phone: date and names, photo, scroll cue. Desktop places the columns explicitly: names and
    // cue left, photo right. The names are never on the photo.
    <div
      className={`grid grid-cols-1 ${frameClass} ${TOP} lg:min-h-[min(720px,92svh)] lg:grid-cols-12 lg:grid-rows-[1fr_auto]`}
    >
      {text}
      {photo}
      <ScrollCue className="flex w-fit items-center gap-2 px-6 py-4 text-(--site-muted) sm:px-12 lg:col-span-5 lg:col-start-1 lg:row-start-2 lg:px-16 lg:pb-16">
        <ArrowDownwardIcon className="text-base" />
      </ScrollCue>
    </div>
  );
}
