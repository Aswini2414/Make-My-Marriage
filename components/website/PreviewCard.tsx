import { formatDate, formatDayMonth } from "@/lib/dates";
import type { Theme } from "@/modules/weddings/schema";
import { CoverImage } from "@/components/site/CoverImage";
import type { CoverFit, CoverFraming } from "@/modules/website/cover";
import { lookFor } from "@/modules/website/themes";
import { Card } from "./Card";
import { headingStyle, initials } from "./LookCard";
import type { Couple, LiveLink } from "./types";

type Props = {
  couple: Couple;
  /** The theme chosen on the page, saved or not. */
  theme: Theme;
  coverUrl?: string;
  /** How the saved cover is framed. */
  framing?: CoverFraming;
  /** Fill the frame or show the whole photo. */
  fit?: CoverFit;
  events: LiveLink[];
};

/** A phone-shaped miniature of the site in the chosen theme. An illustration, not a live page. */
export function PreviewCard({ couple, theme, coverUrl, framing, fit, events }: Props) {
  const look = lookFor(theme);
  const p = look.palette;
  return (
    <Card id="preview" title="Preview" aside={<span className="label">Mobile view</span>}>
      <div
        className="mx-auto w-full max-w-64 overflow-hidden rounded-[22px] border-4 border-ink"
        style={{ background: p.page }}
        data-testid="preview"
        data-theme={theme}
      >
        <div
          className="relative h-32"
          style={
            {
              background: p.panel,
              "--site-page": p.page,
              "--site-rule": p.rule,
            } as React.CSSProperties
          }
        >
          {coverUrl ? (
            // A short-lived signed link, shown and never stored.
            <CoverImage src={coverUrl} alt="" framing={framing ?? {}} fit={fit} priority={false} />
          ) : (
            <div className="flex size-full items-center justify-center">
              <span style={headingStyle(look, "30px")}>{initials(couple)}</span>
            </div>
          )}
        </div>
        <div className="px-4 py-5 text-center">
          <p
            className="text-[10px] font-medium tracking-[0.14em] uppercase"
            style={{ color: p.accentText }}
          >
            {formatDate(couple.weddingDate)}
          </p>
          <p className="mt-1.5 leading-tight" style={headingStyle(look, "22px")}>
            {couple.brideName} &amp; {couple.groomName}
          </p>
          <p className="mt-2 text-[11px] leading-snug" style={{ color: p.muted }}>
            We would love to celebrate with you
          </p>
          {events.length > 0 && (
            <ul
              className="mt-4 space-y-1.5 border-t pt-3 text-left"
              style={{ borderColor: p.soft }}
            >
              {events.slice(0, 2).map((event) => (
                <li
                  key={event.eventId}
                  className="flex justify-between gap-2 text-[11px]"
                  style={{ color: p.text }}
                >
                  <span className="truncate">{event.name}</span>
                  <span className="shrink-0" style={{ color: p.muted }}>
                    {formatDayMonth(event.date)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <p className="mt-3 text-center text-[11px] text-ink-subtle">
        An illustration. Your published site shows your real details.
      </p>
    </Card>
  );
}
