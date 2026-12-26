import type { PublicWebsite } from "@/modules/website/public";
import type { ThemeLook } from "@/modules/website/themes";
import { EventCards } from "./events";
import { headingClass, sectionClass } from "./parts";
import { Band } from "./shell";
import type { ThemeArt } from "./themes/types";

/** The page under the hero: the welcome band, the events (cards) and the gallery when enabled. */
export function Sections({
  site,
  couple,
  look,
  art,
}: {
  site: PublicWebsite;
  couple: string;
  look: ThemeLook;
  art: ThemeArt;
}) {
  const hasEvents = site.events.length > 0;
  return (
    <main>
      <Band tone="light" id="welcome" className="px-6 py-12 text-center md:py-20">
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-5 md:gap-8">
          {art.divider}
          <p className={`${headingClass} text-2xl italic md:text-4xl`}>
            We would love to celebrate with you
          </p>
        </div>
      </Band>
      {hasEvents && (
        <Band tone="tint" labelledBy="events" className="px-5 py-12 sm:px-8 md:py-20">
          <h2 id="events" className="sr-only">
            Events
          </h2>
          <EventCards events={site.events} couple={couple} look={look} art={art} />
        </Band>
      )}
      {site.wedding.galleryEnabled && (
        <Band
          tone={hasEvents ? "light" : "tint"}
          labelledBy="gallery"
          className="px-6 py-14 text-center md:py-20"
        >
          <div className="mx-auto flex max-w-3xl flex-col items-center gap-3">
            {art.divider}
            <h2 id="gallery" className={`${sectionClass} text-3xl`}>
              Photo gallery
            </h2>
            <p className="text-(--site-muted)">Photos are coming soon.</p>
          </div>
        </Band>
      )}
    </main>
  );
}
