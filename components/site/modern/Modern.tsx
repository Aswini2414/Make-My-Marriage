import { framingFromFields, storedFit } from "@/modules/website/cover";
import type { ThemeLook } from "@/modules/website/themes";
import type { PublicWebsite } from "@/modules/website/public";
import { formatDate } from "@/lib/dates";
import { ArrowDownwardIcon, NorthEastIcon } from "@/components/icons";
import { BanyanScene } from "../art/BanyanScene";
import { FitHero } from "../FitHero";
import { OliveBranch, SingleLeaf } from "../art/Ornaments";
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

// The modern family (Studio, Blush): an editorial split hero with line drawings, events as
// divided rows.

type Props = { site: PublicWebsite; couple: string; look: ThemeLook };

function Hero({ site, couple, look }: Props) {
  const { coverUrl, weddingDate, brideName, groomName } = site.wedding;
  // A very long word (16 letters, say) takes a smaller size rather than splitting.
  const longWord = `${brideName} ${groomName}`.split(" ").some((word) => word.length > 13);
  const nameSize = longWord
    ? "text-3xl lg:text-[length:clamp(2rem,12cqw,3.5rem)]"
    : "text-4xl lg:text-[length:clamp(2.25rem,15cqw,4.5rem)]";
  if (coverUrl && storedFit(site.wedding.coverFit) === "fit") {
    // The whole photo, laid out by FitHero; the names are never on it.
    return (
      <header className="border-b border-(--site-rule)">
        <FitHero src={coverUrl} couple={couple} date={formatDate(weddingDate)} look={look} />
      </header>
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
        <OliveBranch className="hidden lg:block" />
        <h1 className={`${headingClass} leading-[1.05] tracking-tight ${nameSize}`}>
          {brideName} &amp;
          <br className="hidden lg:inline" /> {groomName}
        </h1>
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
          <BanyanScene line className="w-full max-w-lg" />
        </div>
      )}
    </div>
  );
  return (
    // Phone: date and names, photo, scroll cue. Desktop places the columns explicitly: names and
    // cue left, photo right. The names are never on the photo.
    <header className="grid grid-cols-1 border-b border-(--site-rule) lg:min-h-[min(720px,92svh)] lg:grid-cols-12 lg:grid-rows-[1fr_auto]">
      {text}
      {photo}
      <ScrollCue className="flex w-fit items-center gap-2 px-6 py-4 text-(--site-muted) sm:px-12 lg:col-span-5 lg:col-start-1 lg:row-start-2 lg:px-16 lg:pb-16">
        <ArrowDownwardIcon className="text-base" />
      </ScrollCue>
    </header>
  );
}

function Events({ site, couple }: Pick<Props, "site" | "couple">) {
  if (site.events.length === 0) return null;
  return (
    <section
      aria-labelledby="events"
      className="mx-auto w-full max-w-5xl px-6 py-4 sm:px-12 md:px-16 md:py-24"
    >
      <h2 id="events" className="sr-only">
        Events
      </h2>
      <ul className="divide-y divide-(--site-rule)">
        {site.events.map((event, i) => (
          <li key={i} className="flex flex-col gap-4 py-6 md:gap-10 md:py-10">
            <article className="grid grid-cols-1 gap-2 md:grid-cols-12 md:gap-8">
              <div className="min-w-0 [overflow-wrap:anywhere] md:col-span-4">
                <div className="flex flex-wrap items-center gap-3">
                  <h3 className={`${headingClass} text-xl md:text-2xl`}>{event.name}</h3>
                  <LiveNow event={event} />
                </div>
                <p className="mt-1 text-sm text-(--site-muted)">{eventWhen(event)}</p>
              </div>
              <div className="flex min-w-0 flex-col gap-1 [overflow-wrap:anywhere] md:col-span-5">
                {venueLine(event) && <p>{venueLine(event)}</p>}
                {event.dressCode && (
                  <p className="text-sm text-(--site-accent-text)">Dress code: {event.dressCode}</p>
                )}
              </div>
              <div className="md:col-span-3 md:text-right">
                <MapLink
                  event={event}
                  className="inline-flex min-h-11 items-center gap-1.5 border-b border-(--site-accent) text-sm font-medium whitespace-nowrap hover:opacity-70"
                >
                  Open in Maps
                  <NorthEastIcon className="text-sm" />
                </MapLink>
              </div>
            </article>
            <WatchLive event={event} couple={couple} modern />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Modern({ site, couple, look }: Props) {
  return (
    <>
      <Hero site={site} couple={couple} look={look} />
      <main>
        <section
          id="welcome"
          // With no events there is nothing to rule off: the footer draws its own line.
          className={`flex flex-col items-center gap-2 px-6 py-10 text-center md:gap-4 md:py-24 ${
            site.events.length > 0 ? "border-b border-(--site-rule)" : ""
          }`}
        >
          <SingleLeaf />
          <p className="text-lg font-light md:text-2xl">We would love to celebrate with you</p>
        </section>
        <Events site={site} couple={couple} />
        {site.wedding.galleryEnabled && (
          <section
            aria-labelledby="gallery"
            className="border-t border-(--site-rule) px-6 py-16 text-center"
          >
            <h2 id="gallery" className={`${headingClass} text-3xl`}>
              Photo gallery
            </h2>
            <p className="mt-3 text-(--site-muted)">Photos are coming soon.</p>
          </section>
        )}
      </main>
    </>
  );
}
