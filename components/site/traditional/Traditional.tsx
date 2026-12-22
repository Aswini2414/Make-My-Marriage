import { framingFromFields, storedFit } from "@/modules/website/cover";
import type { PublicWebsite } from "@/modules/website/public";
import { formatDate } from "@/lib/dates";
import { KeyboardArrowDownIcon, LocationOnIcon, SpaIcon } from "@/components/icons";
import { BanyanScene } from "../art/BanyanScene";
import { Garland, JasmineSprig, LotusDivider } from "../art/Ornaments";
import {
  CoverPhoto,
  eventWhen,
  headingClass,
  LiveNow,
  MapLink,
  ScrollCue,
  venueLine,
  WatchLive,
} from "../parts";

// The traditional family (Kalyanam, Jasmine): a full photo with a garland and a gold frame,
// bordered event cards.

type Props = { site: PublicWebsite; couple: string; garland: "marigold" | "jasmine" };

const chevron = <KeyboardArrowDownIcon className="text-xl" />;

// The small flower in a ring above the names on a photo.
const emblem = (
  <span
    aria-hidden="true"
    className="mb-4 flex size-12 items-center justify-center rounded-full border border-(--site-accent)/70 bg-(--site-secondary)/40"
  >
    <SpaIcon className="text-2xl" />
  </span>
);

function Hero({ site, couple, garland }: Props) {
  const { coverUrl, weddingDate } = site.wedding;
  const date = formatDate(weddingDate);
  if (!coverUrl) {
    return (
      <header className="site-fade relative flex flex-col items-center gap-6 px-6 pb-10 text-center">
        <div className="pointer-events-none absolute inset-3 border border-(--site-accent)/60" />
        <div className="w-screen max-w-full">
          <Garland kind={garland} />
        </div>
        <BanyanScene className="w-full max-w-md" />
        <h1 className={`${headingClass} text-5xl sm:text-7xl`}>{couple}</h1>
        <p className="text-lg text-(--site-muted)">{date}</p>
        <ScrollCue className="flex flex-col items-center gap-1 text-(--site-muted)">
          {chevron}
        </ScrollCue>
      </header>
    );
  }
  if (storedFit(site.wedding.coverFit) === "fit") {
    // The whole photo, with nothing on it: the names and date sit below it on the page colour.
    return (
      <header className="relative flex flex-col bg-(--site-page) text-(--site-text)">
        <div className="w-screen max-w-full">
          <Garland kind={garland} />
        </div>
        <div className="relative aspect-(--cover-phone) sm:aspect-(--cover-desktop) lg:max-h-[max(80svh,560px)]">
          <CoverPhoto
            src={coverUrl}
            couple={couple}
            framing={framingFromFields(site.wedding)}
            fit="fit"
          />
        </div>
        <div className="site-fade relative flex flex-col items-center px-8 pt-12 pb-14 text-center">
          {emblem}
          <h1 className={`${headingClass} text-5xl sm:text-7xl`}>{couple}</h1>
          <p className="mt-4 text-lg text-(--site-muted)">{date}</p>
          <ScrollCue className="mt-10 flex flex-col items-center gap-1 text-(--site-muted)">
            {chevron}
          </ScrollCue>
        </div>
      </header>
    );
  }
  return (
    // The text on the photo is light in every theme, over a deep wash of the theme's text colour
    // (80% or more where the text is, so it passes AA even over a white photo).
    <header className="relative flex aspect-(--cover-phone) flex-col justify-end overflow-hidden bg-(--site-text) text-(--site-page) sm:aspect-(--cover-desktop) sm:min-h-[min(560px,92svh)] lg:max-h-[max(92svh,640px)]">
      <CoverPhoto src={coverUrl} couple={couple} framing={framingFromFields(site.wedding)} />
      <div className="absolute inset-0 bg-linear-to-t from-(--site-text)/90 via-(--site-text)/80 via-55% to-(--site-text)/20" />
      <div className="absolute inset-x-0 top-0">
        <Garland kind={garland} />
      </div>
      <div className="pointer-events-none absolute inset-3 border border-(--site-accent)/60 sm:inset-6" />
      <div className="pointer-events-none absolute inset-5 border border-(--site-accent)/30 sm:inset-8" />
      <div className="site-fade relative flex flex-col items-center px-8 pt-24 pb-14 text-center [text-shadow:0_1px_12px_rgb(0_0_0/0.35)]">
        {emblem}
        <h1 className={`${headingClass} text-5xl sm:text-7xl`}>{couple}</h1>
        <p className="mt-4 text-lg">{date}</p>
        <ScrollCue className="mt-10 flex flex-col items-center gap-1">{chevron}</ScrollCue>
      </div>
    </header>
  );
}

function Events({ site, couple }: Omit<Props, "garland">) {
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
                  <h3 className={`${headingClass} text-2xl md:text-3xl`}>{event.name}</h3>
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

export function Traditional({ site, couple, garland }: Props) {
  return (
    <>
      <Hero site={site} couple={couple} garland={garland} />
      <main>
        <section
          id="welcome"
          className="flex flex-col items-center gap-4 px-6 py-10 text-center md:py-20"
        >
          {garland === "jasmine" && <JasmineSprig />}
          <p className={`${headingClass} text-xl italic md:text-3xl`}>
            We would love to celebrate with you
          </p>
        </section>
        {site.events.length > 0 && <LotusDivider />}
        <Events site={site} couple={couple} />
        {site.wedding.galleryEnabled && (
          <>
            <LotusDivider />
            <section aria-labelledby="gallery" className="px-6 py-16 text-center">
              <h2 id="gallery" className={`${headingClass} text-3xl`}>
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
