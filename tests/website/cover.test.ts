import { describe, expect, it } from "vitest";
import {
  COVER_DEFAULTS,
  COVER_FRAMES,
  clampFraming,
  coverFrameVars,
  coverGeometry,
  coverImageStyle,
  coversFrame,
  dragToFocus,
  fitRect,
  frameRatio,
  insideFrame,
  nudgeFocus,
  photoRect,
  storedFit,
  storedFraming,
  withZoom,
} from "@/modules/website/cover";

const PORTRAIT = { width: 3000, height: 4000 };
const LANDSCAPE = { width: 4000, height: 2500 };
const SQUARE = { width: 1000, height: 1000 };

describe("framing values", () => {
  it("defaults to the middle, a little above the centre, unzoomed", () => {
    expect(COVER_DEFAULTS).toEqual({ focusX: 50, focusY: 35, zoom: 1 });
    expect(clampFraming()).toEqual(COVER_DEFAULTS);
    expect(storedFraming({})).toEqual(COVER_DEFAULTS);
    expect(storedFraming({ coverFocusX: null, coverZoom: null })).toEqual(COVER_DEFAULTS);
  });

  it("pulls every value into its range and replaces a non-number by the default", () => {
    expect(clampFraming({ focusX: -5, focusY: 140, zoom: 0.2 })).toEqual({
      focusX: 0,
      focusY: 100,
      zoom: 1,
    });
    expect(clampFraming({ zoom: 9 }).zoom).toBe(3);
    expect(clampFraming({ focusX: Number.NaN, focusY: Infinity, zoom: Number.NaN })).toEqual({
      focusX: 50,
      focusY: 35,
      zoom: 1,
    });
    expect(clampFraming({ focusX: 12.3456 }).focusX).toBe(12.35);
  });

  it("keeps the focus when zooming and the zoom when nudging", () => {
    const f = { focusX: 30, focusY: 60, zoom: 2 };
    expect(withZoom(f, 2.5)).toEqual({ focusX: 30, focusY: 60, zoom: 2.5 });
    expect(withZoom(f, 99).zoom).toBe(3);
    expect(withZoom(f, 0).zoom).toBe(1);
    expect(nudgeFocus(f, 1, -5)).toEqual({ focusX: 31, focusY: 55, zoom: 2 });
    expect(nudgeFocus(f, -100, 100)).toEqual({ focusX: 0, focusY: 100, zoom: 2 });
  });
});

describe("the CSS for the photo", () => {
  it("sets the position and the scale origin to the focus point", () => {
    expect(coverImageStyle({ focusX: 20, focusY: 80, zoom: 1.5 })).toEqual({
      objectPosition: "20% 80%",
      transformOrigin: "20% 80%",
      transform: "scale(1.5)",
    });
  });

  it("does not scale at zoom 1, and uses the defaults for what is missing", () => {
    expect(coverImageStyle({})).toEqual({
      objectPosition: "50% 35%",
      transformOrigin: "50% 35%",
    });
    expect(coverImageStyle({ focusX: 0, focusY: 100, zoom: 1 }).transform).toBeUndefined();
  });

  it("clamps what it is given, so a bad stored value can never reveal an edge", () => {
    expect(coverImageStyle({ focusX: -40, focusY: 500, zoom: 0.5 })).toEqual({
      objectPosition: "0% 100%",
      transformOrigin: "0% 100%",
    });
    expect(coverImageStyle({ zoom: 10 }).transform).toBe("scale(3)");
  });
});

describe("the frame shapes", () => {
  it("has a desktop and a phone shape for each family, as CSS variables for the heroes", () => {
    expect(coverFrameVars("traditional")).toEqual({
      "--cover-phone": "9 / 19",
      "--cover-desktop": "16 / 9",
    });
    expect(coverFrameVars("modern")).toEqual({
      "--cover-phone": "1 / 1",
      "--cover-desktop": "7 / 6",
    });
    expect(frameRatio(COVER_FRAMES.traditional.desktop)).toBeCloseTo(16 / 9);
  });
});

describe("the photo always fills its frame", () => {
  const frames = [
    { width: 640, height: 360 },
    { width: 360, height: 760 },
    { width: 400, height: 400 },
    { width: 840, height: 720 },
  ];
  const corners = [0, 35, 50, 100];

  it.each([
    ["a portrait photo", PORTRAIT],
    ["a landscape photo", LANDSCAPE],
    ["a square photo", SQUARE],
  ])("leaves no empty edge for %s at zoom 1 and 3, at every corner", (_name, image) => {
    for (const frame of frames) {
      for (const zoom of [1, 1.7, 3]) {
        for (const focusX of corners) {
          for (const focusY of corners) {
            const rect = photoRect(frame, image, { focusX, focusY, zoom });
            expect(coversFrame(frame, rect), JSON.stringify({ frame, zoom, focusX, focusY })).toBe(
              true,
            );
          }
        }
      }
    }
  });

  it("keeps the focus point where it is when zooming", () => {
    const frame = { width: 640, height: 360 };
    const f = { focusX: 20, focusY: 70 };
    const at = (zoom: number) => {
      const rect = photoRect(frame, PORTRAIT, { ...f, zoom });
      // Where the photo's own focus point (as a fraction of the photo) lands in the frame.
      return [rect.left + (f.focusX / 100) * rect.width, rect.top + (f.focusY / 100) * rect.height];
    };
    expect(at(3)[0]).toBeCloseTo(at(1)[0]!);
    expect(at(3)[1]).toBeCloseTo(at(1)[1]!);
  });

  it("shows the top of a tall photo at focus 0 and the bottom at focus 100", () => {
    const frame = { width: 640, height: 360 };
    expect(photoRect(frame, PORTRAIT, { focusX: 50, focusY: 0, zoom: 1 }).top).toBe(0);
    const bottom = photoRect(frame, PORTRAIT, { focusX: 50, focusY: 100, zoom: 1 });
    expect(bottom.top + bottom.height).toBeCloseTo(360);
  });
});

describe("dragging", () => {
  const frame = { width: 640, height: 360 };

  it("moves the photo with the pointer, on the axis that has room", () => {
    const start = { focusX: 50, focusY: 50, zoom: 1 };
    // A tall photo in a wide frame has room only up and down.
    const next = dragToFocus(start, 120, -40, frame, PORTRAIT);
    expect(next.focusX).toBe(50);
    const before = photoRect(frame, PORTRAIT, start);
    const after = photoRect(frame, PORTRAIT, next);
    expect(after.top - before.top).toBeCloseTo(-40, 1);
    expect(after.left - before.left).toBe(0);
  });

  it("follows the pointer exactly when zoomed, on both axes", () => {
    const start = { focusX: 40, focusY: 40, zoom: 2.5 };
    const next = dragToFocus(start, 30, 20, frame, LANDSCAPE);
    const before = photoRect(frame, LANDSCAPE, start);
    const after = photoRect(frame, LANDSCAPE, next);
    // The photo moves by the drag, relative to the zoom origin shift (origin moves with focus).
    expect(next.focusX).toBeLessThan(start.focusX);
    expect(next.focusY).toBeLessThan(start.focusY);
    expect(after.left - before.left).toBeCloseTo(30, 0);
    expect(after.top - before.top).toBeCloseTo(20, 0);
  });

  it("cannot move an axis with no room, and stops at the edges", () => {
    const start = { focusX: 50, focusY: 35, zoom: 1 };
    expect(dragToFocus(start, 99, 99, { width: 400, height: 400 }, SQUARE)).toEqual(start);
    const far = dragToFocus(start, -9999, 9999, frame, PORTRAIT);
    expect(far.focusY).toBe(0);
    expect(dragToFocus(start, 0, -9999, frame, PORTRAIT).focusY).toBe(100);
  });

  it("keeps the zoom", () => {
    expect(dragToFocus({ focusX: 50, focusY: 50, zoom: 2 }, 10, 10, frame, LANDSCAPE).zoom).toBe(2);
  });
});

describe("fit: the whole photo, nothing cropped", () => {
  const photos = {
    tall: { width: 1500, height: 2000 },
    "very tall": { width: 1000, height: 3000 },
    wide: { width: 2000, height: 1125 },
    panorama: { width: 6000, height: 800 },
    square: { width: 1200, height: 1200 },
    tiny: { width: 300, height: 200 },
  };
  const frames = Object.entries(COVER_FRAMES).flatMap(([family, shapes]) =>
    Object.entries(shapes).map(([kind, shape]) => ({
      name: `${family} ${kind}`,
      frame: { width: 100 * shape[0], height: 100 * shape[1] },
    })),
  );

  for (const [photoName, image] of Object.entries(photos)) {
    for (const { name, frame } of frames) {
      it(`shows the ${photoName} photo in full in the ${name} frame`, () => {
        const rect = fitRect(frame, image);
        // Nothing is cropped: the photo's box lies fully inside the frame ...
        expect(insideFrame(frame, rect)).toBe(true);
        // ... keeps its own shape ...
        expect(rect.width / rect.height).toBeCloseTo(image.width / image.height, 6);
        // ... is centred ...
        expect(rect.left).toBeCloseTo(frame.width - rect.left - rect.width, 6);
        expect(rect.top).toBeCloseTo(frame.height - rect.top - rect.height, 6);
        // ... and is never enlarged past its own pixels.
        expect(rect.width).toBeLessThanOrEqual(image.width + 1e-9);
        expect(rect.height).toBeLessThanOrEqual(image.height + 1e-9);
        // The shared dispatcher gives the same box, whatever the fill settings were.
        expect(coverGeometry("fit", frame, image, { focusX: 0, focusY: 100, zoom: 3 })).toEqual(
          rect,
        );
      });
    }
  }

  it("fills the frame to the edge when the photo is bigger and has the frame's shape", () => {
    const rect = fitRect({ width: 160, height: 90 }, { width: 1600, height: 900 });
    expect(rect).toEqual({ left: 0, top: 0, width: 160, height: 90 });
  });

  it("does not enlarge a small photo to the frame", () => {
    const rect = fitRect({ width: 1000, height: 1000 }, photos.tiny);
    expect(rect).toEqual({ left: 350, top: 400, width: 300, height: 200 });
  });

  it("leaves fill alone: still covers the frame at every focus point and zoom", () => {
    const frame = { width: 160, height: 90 };
    for (const image of Object.values(photos).filter((p) => p.width >= 1000)) {
      for (const [focusX, focusY, zoom] of [
        [0, 0, 1],
        [100, 100, 3],
        [50, 35, 1],
        [0, 100, 2.5],
      ] as const) {
        const rect = coverGeometry("fill", frame, image, { focusX, focusY, zoom });
        expect(rect).toEqual(photoRect(frame, image, { focusX, focusY, zoom }));
        expect(coversFrame(frame, rect)).toBe(true);
      }
    }
  });

  it("reads anything but fit as fill", () => {
    expect(storedFit("fit")).toBe("fit");
    for (const v of ["fill", undefined, null, "FIT", "cover", 1]) expect(storedFit(v)).toBe("fill");
  });
});
