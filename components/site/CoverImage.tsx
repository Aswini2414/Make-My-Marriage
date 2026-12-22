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
 * modules/website/cover.ts gives the same box). Nothing is drawn behind it: the frame's own
 * colour shows, and the hero's layout (components/site/FitHero.tsx) decides the frame.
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
  // A photo already in the cache can finish loading before React attaches `onLoad`.
  const handleRef = onSize
    ? (img: HTMLImageElement | null) => {
        if (img?.complete && img.naturalWidth) {
          onSize({ width: img.naturalWidth, height: img.naturalHeight });
        }
      }
    : undefined;
  const priorityProps = priority ? { fetchPriority: "high" as const } : {};

  if (fit === "fit") {
    return (
      <div className="absolute inset-0" data-cover-frame data-cover-fit="fit">
        {/* Served by our own cover route, or a signed link: nothing for next/image to do.
            The box is the whole frame (so nothing moves when it loads) and `scale-down` draws the
            photo inside it, centred, never larger than its own pixels. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={handleRef}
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
          className="size-full object-scale-down select-none"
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
