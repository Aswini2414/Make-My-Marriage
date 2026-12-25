import { describe, expect, it } from "vitest";
import { fitRect, insideFrame } from "@/modules/website/cover";
import {
  aspectOf,
  cardStyle,
  frameVars,
  heroGeometry,
  heroLayout,
  MAX_VH,
  PHONE_MIN,
  PREVIEW_VIEWPORT,
  SPLIT_BELOW,
  TABLET_PX,
  UNKNOWN_ASPECT,
  WIDE_MAX,
} from "@/modules/website/coverLayout";
import { THEME_LIST } from "@/modules/website/themes";

const PHOTOS = {
  tall: { width: 1500, height: 2000 },
  portrait: { width: 900, height: 1200 },
  square: { width: 1200, height: 1200 },
  landscape: { width: 2000, height: 1125 },
  panorama: { width: 4000, height: 800 },
  veryTall: { width: 800, height: 4000 },
  tiny: { width: 300, height: 200 },
  tinyTall: { width: 150, height: 300 },
} as const;

describe("which layout", () => {
  it("is split on computers below 1.15 and clamped from there", () => {
    expect(heroLayout(PHOTOS.tall, "desktop").kind).toBe("split");
    expect(heroLayout(PHOTOS.square, "desktop").kind).toBe("split");
    expect(heroLayout(PHOTOS.veryTall, "desktop").kind).toBe("split");
    expect(heroLayout(PHOTOS.landscape, "desktop").kind).toBe("clamped");
    expect(heroLayout(PHOTOS.panorama, "desktop").kind).toBe("clamped");
    expect(heroLayout({ width: 1149, height: 1000 }, "desktop").kind).toBe("split");
    expect(heroLayout({ width: 1150, height: 1000 }, "desktop").kind).toBe("clamped");
  });

  it("clamps the computer frame between 1.15:1 and 2.4:1 and never splits on phones", () => {
    expect(heroLayout({ width: 1150, height: 1000 }, "desktop").frameAspect).toBeCloseTo(1.15);
    expect(heroLayout({ width: 2400, height: 1000 }, "desktop").frameAspect).toBeCloseTo(2.4);
    expect(heroLayout({ width: 2410, height: 1000 }, "desktop").frameAspect).toBe(WIDE_MAX);
    expect(heroLayout(PHOTOS.panorama, "desktop").frameAspect).toBe(WIDE_MAX);
    for (const photo of Object.values(PHOTOS)) {
      expect(heroLayout(photo, "phone").kind).toBe("clamped");
    }
  });

  it("makes the phone frame the photo's own shape, but never taller than 4:5", () => {
    expect(heroLayout(PHOTOS.landscape, "phone").frameAspect).toBeCloseTo(
      aspectOf(PHOTOS.landscape),
    );
    expect(heroLayout(PHOTOS.panorama, "phone").frameAspect).toBeCloseTo(5);
    expect(heroLayout(PHOTOS.square, "phone").frameAspect).toBe(1);
    expect(heroLayout({ width: 800, height: 1000 }, "phone").frameAspect).toBeCloseTo(PHONE_MIN);
    expect(heroLayout(PHOTOS.tall, "phone").frameAspect).toBe(PHONE_MIN);
    expect(heroLayout(PHOTOS.veryTall, "phone").frameAspect).toBe(PHONE_MIN);
  });

  it("holds a default frame until the photo's size is known", () => {
    for (const viewport of ["desktop", "phone"] as const) {
      for (const unknown of [undefined, { width: 0, height: 0 }]) {
        expect(heroLayout(unknown, viewport)).toEqual({
          kind: "clamped",
          frameAspect: UNKNOWN_ASPECT[viewport],
          known: false,
        });
      }
    }
  });

  it("uses the same split point and clamps the previews do", () => {
    expect(SPLIT_BELOW).toBe(1.15);
    expect(WIDE_MAX).toBe(2.4);
    expect(PHONE_MIN).toBe(0.8);
    expect(MAX_VH).toBe(0.8);
    // The page container's tablet breakpoint (Tailwind's @3xl is 48rem) sits between the two
    // pretend pages, so a preview picks the same layout a guest's screen would.
    expect(TABLET_PX).toBe(768);
    expect(PREVIEW_VIEWPORT.phone.width).toBeLessThan(TABLET_PX);
    expect(PREVIEW_VIEWPORT.desktop.width).toBeGreaterThanOrEqual(TABLET_PX);
  });
});

describe("the whole photo is always inside its frame", () => {
  const pages = [
    { viewport: "desktop", width: 1152, height: 800 },
    { viewport: "desktop", width: 900, height: 600 },
    { viewport: "phone", width: 390, height: 844 },
    { viewport: "phone", width: 320, height: 568 },
  ] as const;

  for (const [name, photo] of Object.entries(PHOTOS)) {
    for (const page of pages) {
      it(`${name} at ${page.viewport} ${page.width}px`, () => {
        const {
          kind,
          frame,
          photo: box,
        } = heroGeometry(photo, page.viewport, page.width, page.height);
        // Nothing cropped: the photo's box lies inside the frame.
        expect(insideFrame(frame, box)).toBe(true);
        // Same shape as the photo (so nothing is squashed) ...
        expect(box.width / box.height).toBeCloseTo(aspectOf(photo), 5);
        // ... never larger than its own pixels ...
        expect(box.width).toBeLessThanOrEqual(photo.width + 1e-6);
        expect(box.height).toBeLessThanOrEqual(photo.height + 1e-6);
        // ... centred in the frame ...
        expect(box.left + box.width / 2).toBeCloseTo(frame.width / 2);
        expect(box.top + box.height / 2).toBeCloseTo(frame.height / 2);
        // ... and on computers never taller than 80% of the window.
        if (page.viewport === "desktop") {
          expect(frame.height).toBeLessThanOrEqual(page.height * MAX_VH + 1e-6);
        }
        if (kind === "split") {
          expect(box).toEqual({ left: 0, top: 0, ...frame });
          expect(frame.width).toBeLessThanOrEqual(page.width / 2 + 1e-6);
        }
      });
    }
  }

  it("does not enlarge a small photo in either layout", () => {
    const split = heroGeometry(PHOTOS.tinyTall, "desktop", 1152, 800);
    expect(split.kind).toBe("split");
    expect(split.photo.width).toBeCloseTo(150);
    const clamped = heroGeometry(PHOTOS.tiny, "desktop", 1152, 800);
    expect(clamped.photo.width).toBeCloseTo(300);
    expect(clamped.photo).toEqual({ ...fitRect(clamped.frame, PHOTOS.tiny) });
    expect(heroGeometry(PHOTOS.tiny, "phone", 390, 844).photo.width).toBeCloseTo(300);
  });

  it("shows a panorama and a very tall photo in full", () => {
    const wide = heroGeometry(PHOTOS.panorama, "desktop", 1152, 800);
    expect(wide.frame.width / wide.frame.height).toBeCloseTo(WIDE_MAX);
    expect(wide.photo.width).toBeCloseTo(wide.frame.width);
    const tall = heroGeometry(PHOTOS.veryTall, "phone", 390, 844);
    expect(tall.frame.width / tall.frame.height).toBeCloseTo(PHONE_MIN);
    expect(tall.photo.height).toBeCloseTo(tall.frame.height);
  });
});

describe("the CSS comes from the same numbers", () => {
  it("gives the card its own shape, at most 80% of the window and its own width", () => {
    const style = cardStyle(PHOTOS.tall);
    expect(style.aspectRatio).toBe("1500 / 2000");
    expect(style.width).toContain("1500px");
    expect(style.width).toContain(`* ${MAX_VH * 100} *`);
  });

  it("sets one frame shape for phones and one for computers", () => {
    expect(frameVars(PHOTOS.tall)).toEqual({ "--fit-phone": "0.8", "--fit-desktop": "0.75" });
    expect(frameVars(PHOTOS.panorama)["--fit-desktop"]).toBe("2.4");
    expect(frameVars(undefined)["--fit-desktop"]).toBe(String(UNKNOWN_ASPECT.desktop));
  });
});

describe("theme tokens for the photo", () => {
  it("puts the photo on the left for Kalyanam and Jasmine and on the right for Studio and Blush", () => {
    const sides = Object.fromEntries(THEME_LIST.map(({ id, look }) => [id, look.photoSide]));
    expect(sides).toEqual({
      kalyanam: "left",
      jasmine: "left",
      studio: "right",
      blush: "right",
      gopuram: "left",
      mayuri: "right",
      pushpa: "left",
      grace: "left",
      linen: "right",
    });
  });

  it("frames the traditional themes in gold and the modern ones with a hairline", () => {
    const frames = Object.fromEntries(THEME_LIST.map(({ id, look }) => [id, look.frame]));
    expect(frames).toEqual({
      kalyanam: "gold",
      jasmine: "gold",
      studio: "hairline",
      blush: "hairline",
      gopuram: "gold",
      mayuri: "gold",
      pushpa: "hairline",
      grace: "hairline",
      linen: "hairline",
    });
  });
});
