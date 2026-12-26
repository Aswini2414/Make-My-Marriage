import type { ReactNode } from "react";
import { formatEventWhen } from "@/lib/dates";
import type { PublicEvent } from "@/modules/website/public";
import { mapsSearchUrl } from "@/modules/vendors/schema";
import type { CoverFit, CoverFraming } from "@/modules/website/cover";
import { CoverImage } from "./CoverImage";
import { LiveStream } from "./LiveStream";

/** The event's own map link, else a Google Maps search for the venue; none without a venue. */
export function eventMapUrl(event: PublicEvent): string | undefined {
  if (event.mapLink) return event.mapLink;
  if (!event.venueName.trim()) return undefined;
  return mapsSearchUrl(venueLine(event), "");
}

export function MapLink({
  event,
  className,
  children,
}: {
  event: PublicEvent;
  className: string;
  children: ReactNode;
}) {
  const href = eventMapUrl(event);
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Open in Maps: ${event.name} (opens in a new tab)`}
      className={className}
    >
      {children}
    </a>
  );
}

/** "Venue, address" on one line, as the design has it. */
export const venueLine = (event: PublicEvent) =>
  [event.venueName, event.address].filter(Boolean).join(", ");

export const eventWhen = (event: PublicEvent) => formatEventWhen(event.date, event.time);

export function LiveNow({ event }: { event: PublicEvent }) {
  if (!event.isLiveNow) return null;
  return (
    <span className="rounded-full bg-(--site-text) px-3 py-1 text-[11px] font-semibold tracking-wider text-(--site-page) uppercase">
      Live now
    </span>
  );
}

/** "Watch live" under an event that has a link. */
export function WatchLive({
  event,
  couple,
  modern = false,
}: {
  event: PublicEvent;
  couple: string;
  modern?: boolean;
}) {
  if (!event.youtubeEmbedUrl) return null;
  return (
    // Traditional: heading and line across the top. Modern: they sit in the left column.
    <div
      className={
        modern
          ? "grid grid-cols-1 gap-3 md:grid-cols-12 md:gap-8"
          : "flex flex-col gap-4 border-t border-(--site-accent)/30 pt-6"
      }
    >
      <div
        className={
          modern
            ? "flex flex-col gap-1 md:col-span-4"
            : "flex flex-col gap-1 md:flex-row md:items-baseline md:justify-between md:gap-4"
        }
      >
        <h4 className="text-[11px] font-semibold tracking-wider text-(--site-accent-text)">
          Watch live
        </h4>
        <p className="text-sm text-(--site-muted)">Can&apos;t be there? Watch the ceremony live.</p>
      </div>
      <div className={modern ? "md:col-span-8" : undefined}>
        <LiveStream
          embedUrl={event.youtubeEmbedUrl}
          title={`${event.name} of ${couple}`}
          modern={modern}
        />
      </div>
    </div>
  );
}

/** A plain link down the page: no script. */
export function ScrollCue({ className, children }: { className: string; children: ReactNode }) {
  return (
    <a href="#welcome" aria-label="Go to the welcome message" className={className}>
      <span aria-hidden="true" className="flex items-center">
        {children}
      </span>
    </a>
  );
}

/** The cover photo, framed as the couple chose: filling the hero, or whole (`fit`). */
export function CoverPhoto({
  src,
  couple,
  framing,
  fit,
}: {
  src: string;
  couple: string;
  framing: Partial<CoverFraming>;
  fit?: CoverFit;
}) {
  return <CoverImage src={src} alt={couple} framing={framing} fit={fit} />;
}

// `anywhere`, not `break-words`: only it lets a flex item shrink below one very long word.
export const headingClass =
  "max-w-full [font-family:var(--site-heading)] font-normal [overflow-wrap:anywhere]";

/** Section titles (events, gallery): the theme's section font, else the heading font. */
export const sectionClass =
  "max-w-full [font-family:var(--site-section)] font-normal [overflow-wrap:anywhere]";
