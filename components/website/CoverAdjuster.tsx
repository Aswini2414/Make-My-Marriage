"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/Button";
import { FormBanner } from "@/components/form/FormBanner";
import { AddIcon, RemoveIcon } from "@/components/icons";
import { CoverImage } from "@/components/site/CoverImage";
import { FitHero } from "@/components/site/FitHero";
import { themeStyle } from "@/components/site/themeStyle";
import { useImageSize } from "@/components/site/useImageSize";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { formatDate } from "@/lib/dates";
import { patchJson } from "@/lib/api-client";
import {
  COVER_FRAMES,
  type CoverFit,
  type CoverFraming,
  frameRatio,
  framingFromFields,
  ZOOM_MAX,
  ZOOM_MIN,
} from "@/modules/website/cover";
import { PREVIEW_VIEWPORT, type Viewport } from "@/modules/website/coverLayout";
import { lookFor, type ThemeLook } from "@/modules/website/themes";
import { ScaledViewport } from "./ScaledViewport";
import {
  type CoverAdjuster as Adjuster,
  useCoverAdjuster,
  useFrameGestures,
  ZOOM_STEP,
} from "./useCoverAdjuster";
import type { Website } from "./types";

type Size = { width: number; height: number };

export const ADJUST_HINT =
  "Drag to choose what guests see. Faces usually look best in the upper half of the frame.";
export const FIT_HINT = "The whole photo is shown, with no empty bars.";

const MODES: { value: CoverFit; label: string }[] = [
  { value: "fill", label: "Fill the frame" },
  { value: "fit", label: "Fit the whole photo" },
];

type Props = {
  website: Website;
  /** A short-lived signed link to the saved photo, or undefined while it is being fetched. */
  coverUrl?: string;
  couple: string;
  /** The wedding date (YYYY-MM-DD), shown under the names in the whole-photo previews. */
  date?: string;
  /** Opened right after choosing a photo: the photo is already saved with the default framing. */
  fresh?: boolean;
  onClose: () => void;
  onSaved: (website: Website) => void;
};

/** One preview: the same CoverImage the site uses, in the frame shape of the saved theme. */
function Frame({
  label,
  shape,
  width,
  src,
  alt,
  adjuster,
  size,
  onSize,
  onError,
  vars,
  viewport,
  look,
  date,
  couple,
}: {
  label: string;
  shape: readonly [number, number];
  width: string;
  src: string;
  alt: string;
  adjuster: Adjuster;
  size?: Size;
  onSize: (size: Size) => void;
  onError: () => void;
  /** The saved theme's page and line colours. */
  vars: React.CSSProperties;
  viewport: Viewport;
  look: ThemeLook;
  date: string;
  couple: string;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const gestures = useFrameGestures(frame, adjuster, size);
  const whole = adjuster.fit === "fit";
  if (whole) {
    // The real hero, at a computer or phone width, scaled down: what guests will see.
    const page = PREVIEW_VIEWPORT[viewport];
    return (
      <figure className="flex min-w-0 flex-col items-center gap-2" style={{ width }}>
        <div
          role="group"
          aria-label={`${label} preview. The whole photo is shown.`}
          className="w-full overflow-hidden rounded-input border border-border bg-ivory select-none"
        >
          <ScaledViewport width={page.width} height={page.height} style={themeStyle(look)}>
            <FitHero
              src={src}
              couple={couple}
              alt={alt}
              date={date}
              look={look}
              preview
              priority={false}
              onSize={onSize}
              onError={onError}
            />
          </ScaledViewport>
        </div>
        <figcaption className="label">{label}</figcaption>
      </figure>
    );
  }
  return (
    <figure className="flex min-w-0 flex-col items-center gap-2" style={{ width }}>
      <div
        ref={frame}
        role="group"
        aria-label={`${label} preview. Use the arrow keys to move the view, and Shift for bigger steps.`}
        style={{ aspectRatio: frameRatio(shape), ...vars, touchAction: "none" }}
        className="relative w-full cursor-grab overflow-hidden rounded-input border border-border bg-ivory outline-none select-none focus-visible:ring-2 focus-visible:ring-plum focus-visible:ring-offset-2 active:cursor-grabbing"
        tabIndex={0}
        {...gestures}
        onPointerCancel={gestures.onPointerUp}
      >
        <CoverImage
          src={src}
          alt={alt}
          framing={adjuster.framing}
          onSize={onSize}
          onError={onError}
          priority={false}
        />
      </div>
      <figcaption className="label">{label}</figcaption>
    </figure>
  );
}

/** The photo adjuster: drag, zoom and see the result as guests will, then Save. */
export function CoverAdjuster({ website, coverUrl, couple, date, fresh, onClose, onSaved }: Props) {
  const toast = useToast();
  const adjuster = useCoverAdjuster(framingFromFields(website), website.coverFit);
  const [size, setSize] = useImageSize();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [broken, setBroken] = useState(false);
  const look = lookFor(website.theme);
  const shownDate = date ? formatDate(date) : "";
  const family = look.family;
  const frames = COVER_FRAMES[family];
  const palette = look.palette;
  const vars = { "--site-page": palette.page, "--site-rule": palette.rule } as React.CSSProperties;
  const whole = adjuster.fit === "fit";

  async function save() {
    if (saving || !website.coverFileId) return;
    setSaving(true);
    setError(undefined);
    const { framing } = adjuster;
    const res = await patchJson<{ website: Website }>("/api/wedding/website/cover", {
      fileId: website.coverFileId,
      coverFocusX: framing.focusX,
      coverFocusY: framing.focusY,
      coverZoom: framing.zoom,
      coverFit: adjuster.fit,
    });
    setSaving(false);
    if (!res.ok) return setError(res.error.fields?.fileId ?? res.error.message);
    onSaved(res.data.website);
    toast("Cover photo adjusted");
    onClose();
  }

  const ready = !!coverUrl && !broken;
  const zoomLabel = `${adjuster.framing.zoom.toFixed(1)}x`;
  return (
    <Modal label="Adjust cover photo" onClose={() => !saving && onClose()} large>
      <h2 className="mb-1 font-display text-[28px] leading-tight text-ink">Adjust cover photo</h2>
      <div className="mt-3 mb-1 flex justify-center">
        <div
          role="radiogroup"
          aria-label="How the photo is shown"
          className="inline-flex max-w-full rounded-full border border-border bg-surface p-1"
        >
          {MODES.map(({ value, label }) => (
            <label
              key={value}
              className="relative flex h-10 cursor-pointer items-center rounded-full px-3 text-sm font-medium whitespace-nowrap text-ink-secondary has-checked:bg-plum has-checked:text-ivory has-focus-visible:ring-2 has-focus-visible:ring-plum has-focus-visible:ring-offset-2 sm:px-4"
            >
              <input
                type="radio"
                name="cover-mode"
                value={value}
                checked={adjuster.fit === value}
                disabled={!ready}
                onChange={() => adjuster.setFit(value)}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
              {label}
            </label>
          ))}
        </div>
      </div>
      {fresh && (
        <p className="mb-3 text-sm text-ink-secondary">
          Your photo is already saved. Cancel keeps it with the default position.
        </p>
      )}
      {!ready ? (
        <p role="status" className="py-16 text-center text-sm text-ink-secondary">
          {broken ? "We couldn’t load your photo just now." : "Getting your photo…"}
        </p>
      ) : (
        <div className="my-4 flex flex-wrap items-end justify-center gap-6 sm:flex-nowrap">
          <Frame
            label="On computers"
            shape={frames.desktop}
            width="min(100%, 28rem)"
            src={coverUrl}
            alt={`${couple}, computer preview`}
            adjuster={adjuster}
            size={size}
            onSize={setSize}
            onError={() => setBroken(true)}
            vars={vars}
            viewport="desktop"
            look={look}
            date={shownDate}
            couple={couple}
          />
          <Frame
            label="On phones"
            shape={frames.phone}
            width={frameRatio(frames.phone) < 1 ? "9rem" : "12rem"}
            src={coverUrl}
            alt={`${couple}, phone preview`}
            adjuster={adjuster}
            size={size}
            onSize={setSize}
            onError={() => setBroken(true)}
            vars={vars}
            viewport="phone"
            look={look}
            date={shownDate}
            couple={couple}
          />
        </div>
      )}
      <p className="mb-4 text-center text-sm text-ink-secondary">
        {whole ? FIT_HINT : ADJUST_HINT}
      </p>

      <div hidden={whole} className="mb-4 flex items-center gap-3">
        <label htmlFor="cover-zoom" className="shrink-0 label">
          Zoom
        </label>
        <button
          type="button"
          aria-label="Zoom out"
          disabled={!ready || whole || adjuster.framing.zoom <= ZOOM_MIN}
          onClick={() => adjuster.zoomBy(-ZOOM_STEP)}
          className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border text-ink disabled:opacity-40"
        >
          <RemoveIcon className="text-xl" aria-hidden="true" />
        </button>
        <input
          id="cover-zoom"
          type="range"
          min={ZOOM_MIN}
          max={ZOOM_MAX}
          step={0.01}
          value={adjuster.framing.zoom}
          disabled={!ready || whole}
          aria-valuetext={zoomLabel}
          onChange={(e) => adjuster.zoomTo(Number(e.target.value))}
          className="h-9 min-w-0 flex-1 accent-plum"
        />
        <button
          type="button"
          aria-label="Zoom in"
          disabled={!ready || whole || adjuster.framing.zoom >= ZOOM_MAX}
          onClick={() => adjuster.zoomBy(ZOOM_STEP)}
          className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border text-ink disabled:opacity-40"
        >
          <AddIcon className="text-xl" aria-hidden="true" />
        </button>
        <span className="w-10 shrink-0 text-right text-sm text-ink-secondary" aria-hidden="true">
          {zoomLabel}
        </span>
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {adjuster.message}
      </p>
      {error && <FormBanner className="mb-4">{error}</FormBanner>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={adjuster.reset}
          disabled={!ready}
          className="h-11 rounded-full px-2 text-sm text-ink-secondary underline underline-offset-4 hover:text-ink disabled:opacity-40"
        >
          Reset
        </button>
        <div className="flex items-center gap-3">
          <Button variant="secondary" className="h-11 px-6" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="h-11 px-6"
            disabled={!ready || !adjuster.changed || saving}
            onClick={() => void save()}
          >
            {saving ? "Saving…" : "Save"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export type { CoverFraming };
