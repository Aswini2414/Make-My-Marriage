// How the website's cover photo is framed. The photo is stored whole; three numbers say which
// point of it stays put in the hero (focus) and how far it is enlarged around that point (zoom).
// One function turns them into CSS and one component draws every cover (components/site/
// CoverImage.tsx), so the site and the adjuster's previews cannot drift apart. No server-only
// imports: the browser and the server both use this file.

export type SiteFamily = "traditional" | "modern";

/** `fill`: the photo fills the frame, framed by the three numbers. `fit`: the whole photo shows. */
export const COVER_FITS = ["fill", "fit"] as const;
export type CoverFit = (typeof COVER_FITS)[number];
export const DEFAULT_FIT: CoverFit = "fill";

/** Anything stored or sent that is not a known mode reads as the default. */
export const storedFit = (value: unknown): CoverFit => (value === "fit" ? "fit" : DEFAULT_FIT);

export type CoverFraming = {
  /** 0 to 100, across: the point of the photo that stays at the same place in the frame. */
  focusX: number;
  /** 0 to 100, down. */
  focusY: number;
  /** 1 to 3: the photo is enlarged around the focus point. 1 is the plain "cover" fit. */
  zoom: number;
};

/** Faces usually sit in the upper half, so the default looks a little above the middle. */
export const COVER_DEFAULTS: CoverFraming = { focusX: 50, focusY: 35, zoom: 1 };
export const FOCUS_MIN = 0;
export const FOCUS_MAX = 100;
export const ZOOM_MIN = 1;
export const ZOOM_MAX = 3;

/**
 * The shape of the photo area in the hero, `[width, height]`, for each theme family. Phones are
 * exact (the height follows the width). On computers the hero's own height cap (92% of the
 * window) can make it a little shorter than the nominal shape.
 */
export const COVER_FRAMES: Record<
  SiteFamily,
  { desktop: readonly [number, number]; phone: readonly [number, number] }
> = {
  traditional: { desktop: [16, 9], phone: [9, 19] },
  modern: { desktop: [7, 6], phone: [1, 1] },
};

export const frameRatio = (shape: readonly [number, number]) => shape[0] / shape[1];

/** The two CSS variables the heroes read for their photo frame (`aspect-(--cover-phone)`). */
export function coverFrameVars(family: SiteFamily): Record<string, string> {
  const { desktop, phone } = COVER_FRAMES[family];
  return {
    "--cover-phone": `${phone[0]} / ${phone[1]}`,
    "--cover-desktop": `${desktop[0]} / ${desktop[1]}`,
  };
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const clamp = (n: number, min: number, max: number, fallback: number) =>
  Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;

/** Every value pulled into its range; a missing or non-number value becomes the default. */
export function clampFraming(f: Partial<CoverFraming> = {}): CoverFraming {
  return {
    focusX: round2(clamp(f.focusX as number, FOCUS_MIN, FOCUS_MAX, COVER_DEFAULTS.focusX)),
    focusY: round2(clamp(f.focusY as number, FOCUS_MIN, FOCUS_MAX, COVER_DEFAULTS.focusY)),
    zoom: round2(clamp(f.zoom as number, ZOOM_MIN, ZOOM_MAX, COVER_DEFAULTS.zoom)),
  };
}

/** The framing stored on a wedding (any of it may be missing) as a complete, valid one. */
export function storedFraming(w: {
  coverFocusX?: number | null;
  coverFocusY?: number | null;
  coverZoom?: number | null;
}): CoverFraming {
  return clampFraming({
    focusX: w.coverFocusX ?? undefined,
    focusY: w.coverFocusY ?? undefined,
    zoom: w.coverZoom ?? undefined,
  });
}

/** The framing from the API's field names (the public payload and the settings). */
export const framingFromFields = (w: {
  coverFocusX: number;
  coverFocusY: number;
  coverZoom: number;
}): CoverFraming => storedFraming(w);

/** The same three values under their API names. */
export const framingFields = (f: CoverFraming) => ({
  coverFocusX: f.focusX,
  coverFocusY: f.focusY,
  coverZoom: f.zoom,
});

export const sameFraming = (a: CoverFraming, b: CoverFraming) =>
  a.focusX === b.focusX && a.focusY === b.focusY && a.zoom === b.zoom;

/**
 * The CSS for the photo. `object-fit: cover` fills the frame for any `object-position`; the point
 * of the photo at X% sits at the frame's X%, which is also the scale origin, so zooming keeps the
 * focus point where it is and never uncovers an edge.
 */
export function coverImageStyle(framing: Partial<CoverFraming>): {
  objectPosition: string;
  transformOrigin: string;
  transform?: string;
} {
  const { focusX, focusY, zoom } = clampFraming(framing);
  const point = `${focusX}% ${focusY}%`;
  return {
    objectPosition: point,
    transformOrigin: point,
    ...(zoom > 1 ? { transform: `scale(${zoom})` } : {}),
  };
}

export type Size = { width: number; height: number };
export type Rect = { left: number; top: number; width: number; height: number };

/** Where the whole photo lies inside the frame (in the frame's pixels) with this framing. */
export function photoRect(frame: Size, image: Size, framing: Partial<CoverFraming>): Rect {
  const { focusX, focusY, zoom } = clampFraming(framing);
  const fit = Math.max(frame.width / image.width, frame.height / image.height);
  const width = image.width * fit;
  const height = image.height * fit;
  const originX = (focusX / 100) * frame.width;
  const originY = (focusY / 100) * frame.height;
  const left = (focusX / 100) * (frame.width - width);
  const top = (focusY / 100) * (frame.height - height);
  return {
    left: originX + zoom * (left - originX),
    top: originY + zoom * (top - originY),
    width: width * zoom,
    height: height * zoom,
  };
}

/** True when the photo covers every pixel of the frame (a small tolerance for rounding). */
export function coversFrame(frame: Size, rect: Rect, tolerance = 1e-6): boolean {
  return (
    rect.left <= tolerance &&
    rect.top <= tolerance &&
    rect.left + rect.width >= frame.width - tolerance &&
    rect.top + rect.height >= frame.height - tolerance
  );
}

/**
 * New focus values after the photo was dragged by (dx, dy) pixels in a frame, so it follows the
 * pointer. The photo moves by `zoom × photo size − frame size` for the whole 0 to 100 range, per
 * axis; an axis with no slack (the photo has the frame's shape at zoom 1) cannot move.
 */
export function dragToFocus(
  start: CoverFraming,
  dx: number,
  dy: number,
  frame: Size,
  image: Size,
): CoverFraming {
  const zoom = clampFraming(start).zoom;
  const fit = Math.max(frame.width / image.width, frame.height / image.height);
  const slackX = zoom * image.width * fit - frame.width;
  const slackY = zoom * image.height * fit - frame.height;
  return clampFraming({
    focusX: slackX > 1e-6 ? start.focusX - (100 * dx) / slackX : start.focusX,
    focusY: slackY > 1e-6 ? start.focusY - (100 * dy) / slackY : start.focusY,
    zoom: start.zoom,
  });
}

/** Moves the focus by whole percentages (arrow keys). Positive is right or down. */
export function nudgeFocus(f: CoverFraming, dx: number, dy: number): CoverFraming {
  return clampFraming({ ...f, focusX: f.focusX + dx, focusY: f.focusY + dy });
}

/** A new zoom, keeping the focus point. */
export const withZoom = (f: CoverFraming, zoom: number): CoverFraming =>
  clampFraming({ ...f, zoom });

/**
 * Where the whole photo lies in "fit" mode: centred, scaled to lie inside the frame, and never
 * enlarged past its own pixels (a small photo stays small).
 */
export function fitRect(frame: Size, image: Size): Rect {
  const scale = Math.min(frame.width / image.width, frame.height / image.height, 1);
  const width = image.width * scale;
  const height = image.height * scale;
  return {
    left: (frame.width - width) / 2,
    top: (frame.height - height) / 2,
    width,
    height,
  };
}

/** The photo's box for either mode (the framing is only used by `fill`). */
export function coverGeometry(
  fit: CoverFit,
  frame: Size,
  image: Size,
  framing: Partial<CoverFraming> = {},
): Rect {
  return fit === "fit" ? fitRect(frame, image) : photoRect(frame, image, framing);
}

/** True when the whole photo lies inside the frame (a small tolerance for rounding). */
export function insideFrame(frame: Size, rect: Rect, tolerance = 1e-6): boolean {
  return (
    rect.left >= -tolerance &&
    rect.top >= -tolerance &&
    rect.left + rect.width <= frame.width + tolerance &&
    rect.top + rect.height <= frame.height + tolerance
  );
}
