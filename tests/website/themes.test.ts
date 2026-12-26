import { describe, expect, it, vi } from "vitest";
import {
  COVER_COMPRESSION,
  compressImage,
  type ImageTools,
  RECEIPT_COMPRESSION,
} from "@/lib/image-compress";
import { THEMES, type Theme } from "@/modules/weddings/schema";
import { lookFor, THEME_LIST, THEME_LOOKS } from "@/modules/website/themes";

describe("theme tokens", () => {
  it("has a look for every theme, in the same order as the server's list", () => {
    expect(THEME_LIST.map((t) => t.id)).toEqual([...THEMES]);
    for (const id of THEMES) {
      const look = THEME_LOOKS[id];
      expect(look.label.toLowerCase()).toBe(id);
      for (const colour of Object.values(look.palette)) expect(colour).toMatch(/^#[0-9A-F]{6}$/i);
    }
  });

  it("uses the colours of the celebration brief (7I)", () => {
    const c = (t: keyof typeof THEME_LOOKS) => THEME_LOOKS[t].celebration;
    expect(c("kalyanam").hero).toMatchObject({ from: "#6E1419", to: "#8B1E24", dark: true });
    expect(c("kalyanam").deco).toMatchObject({ a: "#8B1E24", b: "#D49B27", c: "#F4C44E" });
    expect(c("jasmine").hero).toMatchObject({ from: "#1E4D3B", to: "#2D6A4F" });
    expect(c("blush").hero).toMatchObject({ from: "#9E3B52", via: "#C25970", to: "#E88D72" });
    expect(c("studio").hero).toMatchObject({ from: "#0E2A2B", to: "#1E1328", dark: true });
    expect(c("studio").deco).toMatchObject({ b: "#D4AF37", c: "#F1D98A" });
    expect(THEME_LOOKS.studio.palette.page).toBe("#FAF7F2");
    expect(THEME_LOOKS.studio.palette.soft).toBe("#F9EFF2");
    expect(c("gopuram").hero.from).toBe("#5A1E2B");
    expect(c("gopuram").deco.b).toBe("#B8914F");
    expect(c("mayuri").hero).toMatchObject({ from: "#0F6B6B", to: "#1F7A4D" });
    expect(c("mayuri").deco.b).toBe("#A12B6A");
    expect(c("pushpa").deco).toMatchObject({ a: "#3F6B4A", b: "#D97A8B", c: "#E8A33D" });
    expect(c("grace").deco).toMatchObject({ a: "#5C7A62", b: "#7C93AE", c: "#C8A97E" });
    expect(THEME_LOOKS.linen.palette).toMatchObject({ page: "#F7F2EA", text: "#2B2B2B" });
    expect(THEME_LOOKS.linen.palette.accent).toBe("#B5714F");
    // Dark heroes show their colour around a Fit photo.
    for (const t of ["kalyanam", "gopuram", "mayuri", "studio"] as const) {
      expect(THEME_LOOKS[t].heroFit).toBe("hero");
    }
    for (const t of ["jasmine", "blush", "pushpa", "grace", "linen"] as const) {
      expect(THEME_LOOKS[t].heroFit).toBe("panel");
    }
    expect(THEME_LOOKS.kalyanam.category).toBe("traditional");
    expect(THEME_LOOKS.jasmine.category).toBe("traditional");
    expect(THEME_LOOKS.studio.category).toBe("modern");
    expect(THEME_LOOKS.blush.category).toBe("modern");
  });

  it("treats an unknown theme as a bug: loud in tests, a logged default in production", () => {
    const unknown = "classic" as Theme;
    expect(() => lookFor(unknown)).toThrow(/Unknown theme "classic"/);
    vi.stubEnv("NODE_ENV", "production");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(lookFor(unknown)).toBe(THEME_LOOKS.kalyanam);
      expect(log).toHaveBeenCalledWith(expect.stringContaining("classic"));
    } finally {
      log.mockRestore();
      vi.unstubAllEnvs();
    }
  });

  it("gives every theme a family, a font and a layout the public page can use", () => {
    for (const { look } of THEME_LIST) {
      expect(["traditional", "modern"]).toContain(look.family);
      expect(look.headingFont).toContain(
        `--font-${look.font.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`,
      );
    }
  });

  it("makes the nine themes look different", () => {
    // Gopuram uses Kalyanam's maroon, ivory and gold (the brief's colours), so a theme is told
    // apart by its whole palette and its ornaments, not by one colour.
    const looks = THEME_LIST.map((t) => t.look);
    const signature = (l: (typeof looks)[number]) =>
      JSON.stringify([l.palette, l.ornaments, l.font, l.fillShape]);
    expect(new Set(looks.map(signature)).size).toBe(looks.length);
    // Any two themes differ in the secondary colour or in page and text together.
    for (const [i, x] of looks.entries()) {
      for (const y of looks.slice(i + 1)) {
        const same = (k: "page" | "text" | "accent" | "secondary") => x.palette[k] === y.palette[k];
        expect(same("secondary") && same("page") && same("text")).toBe(false);
      }
    }
    const { studio, blush } = THEME_LOOKS;
    expect(blush.family).toBe(studio.family);
    expect(blush.headingStyle).not.toBe(studio.headingStyle);
    expect(blush.palette.panel).not.toBe(studio.palette.panel);
  });
});

describe("cover compression", () => {
  const image = { width: 4000, height: 3000 };
  const tools = (sizes: number[]) => {
    const calls: { width: number; height: number; quality: number }[] = [];
    const t: ImageTools = {
      decode: async () => image,
      encode: async (_i, width, height, quality) => {
        calls.push({ width, height, quality });
        return new Blob([new Uint8Array(sizes[Math.min(calls.length, sizes.length) - 1]!)]);
      },
    };
    return { t, calls };
  };

  it("shrinks the long edge to 2000 px at quality 0.85 and stops when small enough", async () => {
    const { t, calls } = tools([1_000_000]);
    await compressImage(new Blob(["x"]), t, COVER_COMPRESSION);
    expect(calls).toEqual([{ width: 2000, height: 1500, quality: 0.85 }]);
  });

  it("lowers quality until under 1.5 MB", async () => {
    const { t, calls } = tools([2_000_000, 1_800_000, 1_000_000]);
    await compressImage(new Blob(["x"]), t, COVER_COMPRESSION);
    expect(calls.map((c) => c.quality)).toEqual([0.85, 0.75, 0.65]);
  });

  it("never crops or changes the shape: portrait, landscape and square keep their ratio", async () => {
    for (const [w, h] of [
      [3024, 4032],
      [4032, 3024],
      [6000, 1500],
      [1500, 6000],
      [3000, 3000],
      [1200, 800],
    ] as const) {
      const calls: { width: number; height: number; quality: number }[] = [];
      const t: ImageTools = {
        decode: async () => ({ width: w, height: h }),
        encode: async (_i, width, height, quality) => {
          calls.push({ width, height, quality });
          return new Blob([new Uint8Array(100)]);
        },
      };
      await compressImage(new Blob(["x"]), t, COVER_COMPRESSION);
      const { width, height, quality } = calls[0]!;
      expect(Math.max(width, height)).toBe(Math.min(2000, Math.max(w, h)));
      // Rounding to whole pixels only: the shape is the photo's own, never a crop.
      expect(Math.abs(width / height - w / h) / (w / h)).toBeLessThan(
        1.5 / Math.min(width, height),
      );
      expect(quality).toBe(0.85);
    }
  });

  it("leaves receipts at 1600 px", async () => {
    const { t, calls } = tools([100_000]);
    await compressImage(new Blob(["x"]), t, RECEIPT_COMPRESSION);
    expect(calls[0]).toMatchObject({ width: 1600, height: 1200, quality: 0.8 });
  });
});
