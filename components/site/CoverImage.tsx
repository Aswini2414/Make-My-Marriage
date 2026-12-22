import { type CoverFit, type CoverFraming, coverImageStyle } from "@/modules/website/cover";

type Props = {
  src: string;
  alt: string;
  framing: Partial<CoverFraming>;
  /** `fill` (default) fills the frame and follows `framing`; `fit` shows the whole photo. */
  fit?: CoverFit;
  /** Called when the photo cannot be loaded (the settings page shows a placeholder). */
  onError?: () => void;
  /** Called with the photo's own size, for the adjuster's drag maths. */
  onSize?: (size: { width: number; height: number }) => void;
  priority?: boolean;
};

/**
 * Every cover photo on screen is drawn here: the site's hero and the previews on the Website
 * page. It fills its (relative) parent and reserves no space of its own, so nothing shifts when
 * it loads.
 *
 * Fill: never leaves an empty edge at any focus point or zoom.
 * Fit: the whole photo, centred, never larger than the frame or its own pixels (`fitRect` in
 * modules/website/cover.ts gives the same box), with a thin soft edge, over a blurred, dimmed
 * copy of itself. The copy
 * is decorative and uses the identical address, so the browser fetches the photo once.
 */
export function CoverImage({
  src,
  alt,
  framing,
  fit = "fill",
  onError,
  onSize,
  priority = true,
}: Props) {
  const handleLoad = onSize
    ? (e: React.SyntheticEvent<HTMLImageElement>) =>
        onSize({ width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })
    : undefined;
  const priorityProps = priority ? { fetchPriority: "high" as const } : {};

  if (fit === "fit") {
    return (
      <div
        className="absolute inset-0 isolate overflow-hidden"
        data-cover-frame
        data-cover-fit="fit"
      >
        {/* The photo comes first in the markup, so the browser asks for it (at high priority)
            before the decorative copy below, which then reuses that request. Stacking order is set
            with z-index: copy, wash, photo. */}
        <div className="absolute inset-0 z-20">
          {/* Served by our own cover route, or a signed link: nothing for next/image to do.
              The image's box is always the whole frame (so nothing moves when it loads) and
              `scale-down` draws the photo inside it, centred, never larger than its own pixels. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={alt}
            width={1600}
            height={1067}
            referrerPolicy="no-referrer"
            draggable={false}
            {...priorityProps}
            onError={onError}
            onLoad={handleLoad}
            data-cover-photo
            className="size-full object-scale-down [filter:drop-shadow(0_0_1px_var(--site-rule,var(--color-border)))_drop-shadow(0_2px_10px_color-mix(in_srgb,var(--color-ink)_18%,transparent))] select-none"
          />
        </div>
        {/* The soft background: the same photo, covering the frame, blurred and scaled past the
            edges so no blurred edge shows. Hidden from assistive technology. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt=""
          aria-hidden="true"
          width={1600}
          height={1067}
          referrerPolicy="no-referrer"
          draggable={false}
          data-cover-backdrop
          className="absolute inset-0 z-0 size-full scale-125 object-cover blur-[24px] select-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 z-10 bg-[color-mix(in_srgb,var(--site-page,var(--color-ivory))_35%,transparent)]"
        />
      </div>
    );
  }

  return (
    <div className="absolute inset-0 overflow-hidden" data-cover-frame>
      {/* Served by our own cover route, or a signed link: nothing for next/image to do. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        width={1600}
        height={1067}
        referrerPolicy="no-referrer"
        draggable={false}
        {...priorityProps}
        onError={onError}
        onLoad={handleLoad}
        className="size-full object-cover select-none"
        style={coverImageStyle(framing)}
      />
    </div>
  );
}
