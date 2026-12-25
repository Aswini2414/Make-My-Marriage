import { framingFromFields, storedFit } from "@/modules/website/cover";
import type { Theme } from "@/modules/weddings/schema";
import type { ThemeLook } from "@/modules/website/themes";
import type { PublicWebsite } from "@/modules/website/public";
import { formatDate } from "@/lib/dates";
import { KeyboardArrowDownIcon, LocationOnIcon } from "@/components/icons";
import { FitHero } from "../FitHero";
import type { HeroSlots } from "../wording";
import { JasmineSprig } from "../art/Ornaments";
import { SectionDivider, TopOrnament } from "../art/registry";
import { NoCoverArt } from "../art/Scenes";
import {
  CoverPhoto,
  eventWhen,
  headingClass,
  sectionClass,
  LiveNow,
  MapLink,
  ScrollCue,
  venueLine,
  WatchLive,
} from "../parts";
import {
  BlessingLine,
  CountdownLine,
  HostsLine,
  SecondaryNames,
  SymbolSlot,
  type Wording,
} from "../wording";

// The traditional layout (Kalyanam, Jasmine, Gopuram, Mayuri, Pushpa, Grace): a framed hero with
// the theme's top ornament, bordered event cards. Everything theme-specific comes from the tokens.

type Props = {
  site: PublicWebsite;
  couple: string;
  theme: Theme;
  look: ThemeLook;
  wording: Wording;
};

const chevron = <KeyboardArrowDownIcon className="text-xl" />;

function Hero({ site, couple, theme, look, wording }: Props) {
  const { coverUrl, weddingDate } = site.wedding;
  const date = formatDate(weddingDate);
  const symbol = <SymbolSlot wording={wording} look={look} />;
  const hasSymbol = !!wording.symbol || look.ornaments?.crown === "gopuram";
  if (!coverUrl) {
    return (
      <header className="site-fade relative flex flex-col items-center gap-6 px-6 pb-10 text-center">
        <div className="pointer-events-none absolute inset-3 border border-(--site-accent)/60" />
        <div className="w-screen max-w-full">
          <TopOrnament look={look} />
        </div>
        <NoCoverArt theme={theme} className="w-full max-w-md" />
        <SymbolSlot wording={wording} look={look} crown={false} />
        <div className="flex flex-col items-center gap-2">
          <BlessingLine wording={wording} className="text-(--site-muted)" />
          <h1 className={`${headingClass} text-5xl sm:text-7xl`}>{couple}</h1>
          <SecondaryNames wording={wording} className="text-(--site-muted)" />
          <HostsLine wording={wording} className="text-(--site-muted)" />
        </div>
        <div className="flex flex-col items-center gap-1">
          <p className="text-lg text-(--site-muted)">{date}</p>
          <CountdownLine wording={wording} className="text-(--site-accent-text)" />
        </div>
        <ScrollCue className="flex flex-col items-center gap-1 text-(--site-muted)">
          {chevron}
        </ScrollCue>
      </header>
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
      <header className="relative flex flex-col bg-(--site-page) text-(--site-text)">
        <div className="w-screen max-w-full">
          <TopOrnament look={look} />
        </div>
        <FitHero src={coverUrl} couple={couple} date={date} look={look} slots={slots} />
      </header>
    );
  }
  // In Fill the names sit on the photo, so the symbol sits above it, on the page colour.
  const shape = SHAPE[look.fillShape];
  return (
    <header className={`relative flex flex-col bg-(--site-page) ${shape.outer}`}>
      {hasSymbol && (
        <div data-symbol-strip className="px-6 pt-6 text-center">
          {symbol}
        </div>
      )}
      <div
        data-fill-shape={look.fillShape}
        style={shape.radius ? { borderRadius: shape.radius } : undefined}
        // The text on the photo is light in every theme, over a deep wash of the theme's text colour
        // (80% or more where the text is, so it passes AA even over a white photo).
        className={`relative flex aspect-(--cover-phone) flex-col justify-end overflow-hidden bg-(--site-text) text-(--site-page) sm:aspect-(--cover-desktop) sm:min-h-[min(560px,92svh)] lg:max-h-[max(92svh,640px)] ${shape.inner}`}
      >
        <CoverPhoto src={coverUrl} couple={couple} framing={framingFromFields(site.wedding)} />
        <div className="absolute inset-0 bg-linear-to-t from-(--site-text)/90 via-(--site-text)/80 via-55% to-(--site-text)/20" />
        <div className="absolute inset-x-0 top-0">
          <TopOrnament look={look} />
        </div>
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
    </header>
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

function Events({ site, couple }: Pick<Props, "site" | "couple">) {
  if (site.events.length === 0) return null;
  return (
    <section
      aria-labelledby="events"
      className="mx-auto w-full max-w-4xl px-5 py-10 sm:px-8 md:py-20"
    >
      <h2 id="events" className="sr-only">
        Events
      </h2>
      <ul className="flex flex-col gap-4 md:gap-8">
        {site.events.map((event, i) => (
          <li
            key={i}
            className="flex flex-col gap-4 rounded-lg border border-(--site-accent) bg-surface/80 p-5 md:gap-8 md:p-8"
          >
            <article className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="flex min-w-0 flex-col gap-2 [overflow-wrap:anywhere]">
                <div className="flex flex-wrap items-center gap-3">
                  <h3 className={`${sectionClass} text-2xl md:text-3xl`}>{event.name}</h3>
                  <LiveNow event={event} />
                </div>
                <p className="text-(--site-muted)">{eventWhen(event)}</p>
                {venueLine(event) && <p className="text-(--site-muted)">{venueLine(event)}</p>}
                {event.dressCode && (
                  <p className="text-sm font-medium text-(--site-accent-text)">
                    Dress code: {event.dressCode}
                  </p>
                )}
              </div>
              <MapLink
                event={event}
                className="inline-flex min-h-11 w-fit shrink-0 items-center gap-1.5 text-sm font-medium whitespace-nowrap text-(--site-accent-text) underline decoration-(--site-accent) underline-offset-4 md:gap-2 md:rounded-full md:border md:border-(--site-accent-text) md:px-5 md:no-underline md:hover:bg-(--site-soft)"
              >
                <LocationOnIcon className="text-lg" />
                Open in Maps
              </MapLink>
            </article>
            <WatchLive event={event} couple={couple} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Traditional({ site, couple, theme, look, wording }: Props) {
  return (
    <>
      <Hero site={site} couple={couple} theme={theme} look={look} wording={wording} />
      <main>
        <section
          id="welcome"
          className="flex flex-col items-center gap-4 px-6 py-10 text-center md:py-20"
        >
          {look.garland === "jasmine" && look.ornaments?.top === undefined && <JasmineSprig />}
          <p className={`${headingClass} text-xl italic md:text-3xl`}>
            We would love to celebrate with you
          </p>
        </section>
        {site.events.length > 0 && <SectionDivider look={look} />}
        <Events site={site} couple={couple} />
        {site.wedding.galleryEnabled && (
          <>
            <SectionDivider look={look} />
            <section aria-labelledby="gallery" className="px-6 py-16 text-center">
              <h2 id="gallery" className={`${sectionClass} text-3xl`}>
                Photo gallery
              </h2>
              <p className="mt-3 text-(--site-muted)">Photos are coming soon.</p>
            </section>
          </>
        )}
      </main>
    </>
  );
}
