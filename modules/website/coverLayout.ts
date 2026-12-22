// How the whole cover photo ("Fit the whole photo") is laid out. Every constant and every bit of
// the maths is here, and the public hero and both adjuster previews use only this, so they cannot
// drift apart. The photo is never cropped and never blurred: a different layout shows all of it.
// No server-only imports: the browser and the server both use this file.

import { fitRect, type Rect, type Size } from "./cover";

/** Width over height below this (portrait and near-square) is the split hero on computers. */
export const SPLIT_BELOW = 1.15;
/** On computers the frame is never wider than this (width over height). */
export const WIDE_MAX = 2.4;
/** On phones the frame is never taller than 4:5 (width over height of at least 0.8). */
export const PHONE_MIN = 4 / 5;
/** The photo is at most this share of the window height. */
export const MAX_VH = 0.8;
/** The page container is this wide (px) at most; below it the page is a tablet or phone. */
export const TABLET_PX = 768;
/** What the browser has not yet told us: the frame held until the photo's own size arrives. */
export const UNKNOWN_ASPECT = { desktop: 16 / 10, phone: 4 / 5 } as const;
/** The pretend page the dashboard previews draw the real hero in, then scale down. */
export const PREVIEW_VIEWPORT = {
  desktop: { width: 1200, height: 800 },
  phone: { width: 390, height: 844 },
} as const;
/** Width of the page container on computers (the hero never goes wider than this). */
export const CONTAINER_MAX = 1152;
/** In the split hero the photo card takes this share of the container's width. */
export const SPLIT_PHOTO_SHARE = 0.5;

export type Viewport = keyof typeof PREVIEW_VIEWPORT;
export type HeroKind = "split" | "clamped";

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export const aspectOf = (image: Size) => image.width / image.height;

/** Which layout, and the shape of the photo's frame, for a photo (or no size yet). */
export function heroLayout(
  image: Size | undefined,
  viewport: Viewport,
): { kind: HeroKind; frameAspect: number; known: boolean } {
  if (!image || !(image.width > 0) || !(image.height > 0)) {
    return { kind: "clamped", frameAspect: UNKNOWN_ASPECT[viewport], known: false };
  }
  const aspect = aspectOf(image);
  if (viewport === "phone") {
    return { kind: "clamped", frameAspect: Math.max(aspect, PHONE_MIN), known: true };
  }
  if (aspect < SPLIT_BELOW) return { kind: "split", frameAspect: aspect, known: true };
  return { kind: "clamped", frameAspect: clamp(aspect, SPLIT_BELOW, WIDE_MAX), known: true };
}

/**
 * The frame and the photo inside it, in pixels, for a page `containerWidth` wide in a window
 * `windowHeight` tall. `frame` is the card in the split hero (the photo has its own shape, so it
 * fills the card) and the clamped frame otherwise; `photo` lies inside `frame`, centred, never
 * larger than the photo's own pixels.
 */
export function heroGeometry(
  image: Size,
  viewport: Viewport,
  containerWidth: number,
  windowHeight: number,
): { kind: HeroKind; frame: Size; photo: Rect } {
  const { kind, frameAspect } = heroLayout(image, viewport);
  const maxHeight = windowHeight * MAX_VH;
  if (kind === "split") {
    const column = containerWidth * SPLIT_PHOTO_SHARE;
    const width = Math.min(column, image.width, maxHeight * frameAspect);
    const frame = { width, height: width / frameAspect };
    return { kind, frame, photo: { left: 0, top: 0, ...frame } };
  }
  const width = containerWidth;
  const height =
    viewport === "phone" ? width / frameAspect : Math.min(width / frameAspect, maxHeight);
  const frame = { width, height };
  return { kind, frame, photo: fitRect(frame, image) };
}

/** The CSS the split card needs: its own shape, at most 80% of the window and its own size. */
export function cardStyle(image: Size): { aspectRatio: string; width: string } {
  return {
    aspectRatio: `${image.width} / ${image.height}`,
    width: `min(100%, ${image.width}px, calc(var(--site-vh, 1svh) * ${MAX_VH * 100} * ${aspectOf(image)}))`,
  };
}

/** The frame shapes as CSS variables, for the phone and the computer hero. */
export function frameVars(image: Size | undefined): Record<string, string> {
  return {
    "--fit-phone": String(heroLayout(image, "phone").frameAspect),
    "--fit-desktop": String(heroLayout(image, "desktop").frameAspect),
  };
}

/** The tallest the photo gets on a computer. */
export const MAX_HEIGHT_CSS = `calc(var(--site-vh, 1svh) * ${MAX_VH * 100})`;
