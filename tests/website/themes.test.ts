import { describe, expect, it } from "vitest";
import {
  COVER_COMPRESSION,
  compressImage,
  type ImageTools,
  RECEIPT_COMPRESSION,
} from "@/lib/image-compress";
import { THEMES } from "@/modules/weddings/schema";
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

  it("uses the palettes from the brief", () => {
    expect(THEME_LOOKS.kalyanam.palette).toMatchObject({
      text: "#5A1E2B",
      page: "#FBF6EE",
      accent: "#B8914F",
      secondary: "#2F4A3A",
    });
    expect(THEME_LOOKS.studio.palette).toMatchObject({
      page: "#FFFFFF",
      text: "#17141C",
      accent: "#C8A97E",
    });
    expect(THEME_LOOKS.kalyanam.mood).toBe("Traditional");
    expect(THEME_LOOKS.jasmine.mood).toBe("Traditional");
    expect(THEME_LOOKS.studio.mood).toBe("Modern");
    expect(THEME_LOOKS.blush.mood).toBe("Modern");
  });

  it("reads an unknown theme as Kalyanam", () => {
    expect(lookFor("classic")).toBe(THEME_LOOKS.kalyanam);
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

  it("leaves receipts at 1600 px", async () => {
    const { t, calls } = tools([100_000]);
    await compressImage(new Blob(["x"]), t, RECEIPT_COMPRESSION);
    expect(calls[0]).toMatchObject({ width: 1600, height: 1200, quality: 0.8 });
  });
});
