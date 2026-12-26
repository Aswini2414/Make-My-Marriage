import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { THEME_ART_FILES } from "@/components/site/themeArt";
import { THEMES } from "@/modules/weddings/schema";
import { ART } from "./art";

// The theme artwork is server-rendered markup in the page, so its weight is what a guest downloads:
// at most 60 KB gzipped per theme (all its pieces together, phone and computer forms both, since
// CSS hides the ones a phone doesn't show). `npm run build` runs this test first.
const BUDGET = 60 * 1024;

describe("the theme artwork", () => {
  it.each(THEMES)("%s stays within 60 KB gzipped", (theme) => {
    const art = ART[theme];
    const pieces: ReactNode[] = [];
    for (const [key, value] of Object.entries(art)) {
      if (key === "monogram") pieces.push(art.monogram!(["R", "K"], "hero"));
      else if (key === "flank") pieces.push(art.flank!.left, art.flank!.right);
      else pieces.push(value as ReactNode);
    }
    const html = renderToStaticMarkup(<div>{pieces}</div>);
    const size = gzipSync(html).length;
    console.info(
      `${theme}: ${(size / 1024).toFixed(1)} KB gzipped (${(html.length / 1024).toFixed(1)} KB raw)`,
    );
    expect(size).toBeLessThanOrEqual(BUDGET);
  });

  it("is only ever imported on the server: no client component reaches a theme's artwork", () => {
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? walk(path) : /\.(ts|tsx)$/.test(name) ? [path] : [];
      });
    const clients = ["components", "app"]
      .flatMap(walk)
      .filter((file) => /^\s*["']use client["']/.test(readFileSync(file, "utf8")));
    expect(clients.length).toBeGreaterThan(0);
    for (const file of clients) {
      const source = readFileSync(file, "utf8");
      expect(source, file).not.toMatch(
        /themes\/(kalyanam|jasmine|studio|blush|gopuram|mayuri|pushpa|grace|linen)/,
      );
      expect(source, file).not.toMatch(/themeArt/);
    }
  });

  it("has one module per theme, loaded one at a time", () => {
    expect([...THEME_ART_FILES].sort()).toEqual([...THEMES].sort());
  });
});
