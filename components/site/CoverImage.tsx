import { type CoverFraming, coverImageStyle } from "@/modules/website/cover";

type Props = {
  src: string;
  alt: string;
  framing: Partial<CoverFraming>;
  /** Called when the photo cannot be loaded (the settings page shows a placeholder). */
  onError?: () => void;
  /** Called with the photo's own size, for the adjuster's drag maths. */
  onSize?: (size: { width: number; height: number }) => void;
  priority?: boolean;
};

/**
 * Every cover photo on screen is drawn here: the site's hero and the previews on the Website
 * page. It fills its (relative) parent, never leaves an empty edge at any focus point or zoom, and
 * reserves no space of its own, so nothing shifts when it loads.
 */
export function CoverImage({ src, alt, framing, onError, onSize, priority = true }: Props) {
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
        {...(priority ? { fetchPriority: "high" as const } : {})}
        onError={onError}
        onLoad={
          onSize
            ? (e) =>
                onSize({
                  width: e.currentTarget.naturalWidth,
                  height: e.currentTarget.naturalHeight,
                })
            : undefined
        }
        className="size-full object-cover select-none"
        style={coverImageStyle(framing)}
      />
    </div>
  );
}
