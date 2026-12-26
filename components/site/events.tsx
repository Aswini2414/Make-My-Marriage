import type * as React from "react";
import type { PublicEvent } from "@/modules/website/public";
import { eventIconKey } from "@/modules/website/eventIcon";
import type { ThemeLook } from "@/modules/website/themes";
import { LocationOnIcon } from "@/components/icons";
import { EventIcon } from "./art/EventIcons";
import { eventWhen, LiveNow, MapLink, sectionClass, venueLine, WatchLive } from "./parts";
import type { ThemeArt } from "./themes/types";

// The event cards (7I): a soft-shadowed, themed card per event with a coloured medallion and the
// icon for the event's name. An event with a live stream spans two columns (the stream needs the
// room). Only what the wedding has entered is shown.

const bracket = "pointer-events-none absolute size-4 border-(--site-deco-a) aria-hidden:block";

export function EventCards({
  events,
  couple,
  look,
  art,
}: {
  events: PublicEvent[];
  couple: string;
  look: ThemeLook;
  art: ThemeArt;
}) {
  const { card, medallions, feature } = look.celebration;
  return (
    <ul className="mx-auto grid max-w-6xl grid-cols-1 gap-5 md:grid-flow-dense md:grid-cols-2 md:items-start md:gap-6 lg:grid-cols-3">
      {events.map((event, i) => {
        const kind = eventIconKey(event.name);
        const m = medallions[kind];
        const dark = !!feature && !!event.youtubeEmbedUrl;
        return (
          <li
            key={i}
            data-event-card
            data-card-style={card.style}
            style={
              dark
                ? ({
                    background: feature.bg,
                    borderColor: feature.border,
                    color: feature.text,
                    // The text colours inside it follow the card (WatchLive and the map link read these).
                    "--site-text": feature.text,
                    "--site-muted": feature.muted,
                    "--site-accent-text": feature.text,
                    "--site-soft": feature.bg,
                  } as React.CSSProperties)
                : undefined
            }
            className={`relative flex min-w-0 flex-col gap-4 rounded-xl border-2 bg-(--site-card-bg) p-6 [overflow-wrap:anywhere] text-(--site-text) shadow-[0_14px_32px_-16px_var(--site-card-shadow)] md:p-7 ${
              event.youtubeEmbedUrl ? "md:col-span-2" : ""
            } ${dark ? "" : "border-(--site-card-border)"}`}
          >
            {card.style === "brackets" && (
              <>
                <span
                  aria-hidden="true"
                  className={`${bracket} top-2 left-2 border-t-2 border-l-2`}
                />
                <span
                  aria-hidden="true"
                  className={`${bracket} top-2 right-2 border-t-2 border-r-2`}
                />
                <span
                  aria-hidden="true"
                  className={`${bracket} bottom-2 left-2 border-b-2 border-l-2`}
                />
                <span
                  aria-hidden="true"
                  className={`${bracket} right-2 bottom-2 border-r-2 border-b-2`}
                />
              </>
            )}
            {card.style === "numbered" && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-3 right-5 [font-family:var(--site-heading)] text-5xl leading-none font-light text-transparent [-webkit-text-stroke:1px_var(--site-accent)]"
              >
                {String(i + 1).padStart(2, "0")}
              </span>
            )}
            {art.card && !dark && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 right-0 size-14 overflow-hidden"
              >
                {art.card}
              </div>
            )}
            <article className="relative z-10 flex min-w-0 flex-col gap-3">
              <span
                aria-hidden="true"
                style={{ background: m.bg, borderColor: m.ring, color: m.icon }}
                className="flex size-12 items-center justify-center rounded-full border-2 shadow-sm"
              >
                <EventIcon kind={kind} className="size-7" />
              </span>
              <div className="flex flex-wrap items-center gap-3">
                <h3 className={`${sectionClass} text-2xl md:text-3xl`}>{event.name}</h3>
                <LiveNow event={event} />
              </div>
              <p className="text-sm font-medium text-(--site-accent-text)">{eventWhen(event)}</p>
              {venueLine(event) && <p className="text-(--site-muted)">{venueLine(event)}</p>}
              {event.dressCode && (
                <p className="text-sm text-(--site-muted)">Dress code: {event.dressCode}</p>
              )}
              <MapLink
                event={event}
                className="mt-1 inline-flex min-h-11 w-fit items-center gap-1.5 rounded-full border border-current px-5 text-sm font-medium whitespace-nowrap hover:bg-(--site-soft) hover:text-(--site-text)"
              >
                <LocationOnIcon className="text-lg" />
                Open in Maps
              </MapLink>
            </article>
            <div className="relative z-10">
              <WatchLive event={event} couple={couple} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
