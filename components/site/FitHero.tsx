"use client";

import { useState } from "react";
import { ArrowDownwardIcon, SpaIcon } from "@/components/icons";
import {
  cardStyle,
  frameVars,
  heroLayout,
  MAX_HEIGHT_CSS,
  type HeroKind,
} from "@/modules/website/coverLayout";
import type { Size } from "@/modules/website/cover";
import type { ThemeLook } from "@/modules/website/themes";
import { OliveBranch, JasmineSprig } from "./art/Ornaments";
import { CoverImage } from "./CoverImage";
import { headingClass } from "./parts";
import type { HeroSlots } from "./wording";
import { useImageSize } from "./useImageSize";

type Props = {
  src: string;
  /** "Radha & Krishna": the heading and the photo's alt text. */
  couple: string;
  /** The wedding date, already formatted. */
  date: string;
  look: Pick<ThemeLook, "photoSide" | "frame" | "family" | "garland">;
  /** The photo's alt text, when it is not the couple's names. */
  alt?: string;
  /** In the settings page's previews: no scroll cue, and the names are not a page heading. */
  preview?: boolean;
  priority?: boolean;
  /** The couple's optional wording and symbol, drawn around the names (never on the photo). */
  slots?: HeroSlots;
  /** Told the photo's own size when it is known (the adjuster uses it too). */
  onSize?: (size: Size) => void;
  onError?: () => void;
};

/** The small flower in a ring that Kalyanam puts above the names. */
const emblem = (
  <span
    aria-hidden="true"
    className="flex size-12 items-center justify-center rounded-full border border-(--site-accent)/70 bg-(--site-secondary)/40"
  >
    <SpaIcon className="text-2xl" />
  </span>
);

function Illustration({ look }: { look: Props["look"] }) {
  if (look.family === "modern") return <OliveBranch />;
  return look.garland === "jasmine" ? <JasmineSprig className="size-12" /> : emblem;
}

// The photo's frame, from the theme: a thin antique-gold border with a small inner margin, or a
// hairline. Drawn from the tablet width up; on a phone the photo runs the full width.
const FRAME: Record<Props["look"]["frame"], string> = {
  gold: "@3xl:border @3xl:border-(--site-accent) @3xl:p-2",
  hairline: "@3xl:border @3xl:border-(--site-rule)",
};

/**
 * The whole cover photo, never cropped and never blurred, shown by layout (the numbers and the
 * rules are in modules/website/coverLayout.ts). One component for the public site and the
 * adjuster's two previews. The page's own width decides phone or computer (container queries),
 * so it is right on the first paint; the photo's own shape, read when it loads, decides between
 * the split hero and the clamped frame.
 *
 * - Phone: the photo full width in its own shape (at most 4:5 tall), then the names.
 * - Computer, portrait or square: a framed card on the theme's side, the names beside it.
 * - Computer, landscape: a frame between 1.15:1 and 2.4:1, the names below it.
 * Anything that does not match its frame sits centred in it on the theme's colour. The names
 * and the date are never on the photo.
 */
/** Keyed on the photo's address, so a new photo starts again with nothing remembered. */
export function FitHero(props: Props) {
  return <Hero key={props.src} {...props} />;
}

function Hero({
  src,
  couple,
  date,
  look,
  alt,
  preview = false,
  priority = true,
  slots,
  onSize,
  onError,
}: Props) {
  const Name = preview ? "p" : "h1";
  const [size, report] = useImageSize();
  const [failed, setFailed] = useState(false);
  const pending = !size && !failed;
  const kind: HeroKind = size ? heroLayout(size, "desktop").kind : "clamped";
  const split = !failed && kind === "split";
  const right = look.photoSide === "right";
  return (
    <div
      className={`@container bg-(--site-page) text-(--site-text) ${
        pending ? "fit-pending @3xl:min-h-[calc(var(--site-vh,1svh)*80)]" : ""
      }`}
      data-fit-hero
      data-layout={failed ? "text" : kind}
      data-side={look.photoSide}
      style={
        {
          ...frameVars(size),
          "--fit-max-h": MAX_HEIGHT_CSS,
          ...(split && size ? { "--fit-card-w": cardStyle(size).width } : {}),
        } as React.CSSProperties
      }
    >
      <div
        className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center @3xl:gap-12 @3xl:px-8 @3xl:py-10 @3xl:data-[split=true]:grid-cols-2"
        data-split={split}
      >
        <div
          data-fit-frame
          className={`relative aspect-(--fit-phone) w-full bg-(--site-page) @3xl:aspect-(--fit-desktop) @3xl:max-h-(--fit-max-h) @3xl:justify-self-center @3xl:rounded-lg @3xl:shadow-[0_12px_32px_-14px_color-mix(in_srgb,var(--site-text)_35%,transparent)] ${FRAME[look.frame]} ${
            split ? "@3xl:w-(--fit-card-w)" : ""
          } ${split && right ? "@3xl:order-2" : ""} ${failed ? "hidden" : ""}`}
        >
          <div className="relative size-full overflow-hidden @3xl:rounded-sm">
            <CoverImage
              src={src}
              alt={alt ?? couple}
              framing={{}}
              fit="fit"
              priority={priority}
              onSize={(next) => {
                setFailed(false);
                report(next);
                onSize?.(next);
              }}
              onError={() => {
                setFailed(true);
                onError?.();
              }}
            />
          </div>
        </div>
        <div
          data-fit-text
          className={`site-fade flex flex-col items-center gap-4 px-8 pt-10 pb-12 text-center ${
            split ? "@3xl:py-0" : ""
          }`}
        >
          {/* A chosen symbol replaces the little emblem; "none" removes it (the modern themes keep their olive line). */}
          {slots?.symbol ??
            (!slots || look.family === "modern" ? <Illustration look={look} /> : null)}
          {slots?.blessing}
          <Name className={`${headingClass} text-4xl leading-tight @3xl:text-6xl`}>{couple}</Name>
          {slots?.mid}
          <p className="text-lg text-(--site-muted)">{date}</p>
          {slots?.countdown}
          {!preview && (
            <a
              href="#welcome"
              className="mt-6 flex flex-col items-center gap-1 text-(--site-muted)"
            >
              <span className="text-[11px] font-semibold tracking-widest">Scroll</span>
              <ArrowDownwardIcon className="text-base" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
