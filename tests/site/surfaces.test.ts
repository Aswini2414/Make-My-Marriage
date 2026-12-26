import { describe, expect, it } from "vitest";
import { THEMES } from "@/modules/weddings/schema";
import { surfacesFor, THEME_LOOKS } from "@/modules/website/themes";
import { contrast } from "./contrast";

// Every text and icon colour of every theme on the surface it is drawn on (4.5:1 for text, 3:1
// for the event icons). Decoration colours carry no text and are not listed.
describe.each(THEMES)("the %s celebration look", (theme) => {
  it("keeps every text colour readable on its surface", () => {
    const bad = surfacesFor(THEME_LOOKS[theme])
      .map((s) => ({ ...s, ratio: contrast(s.fg, s.bg) }))
      .filter((s) => s.ratio < s.min)
      .map((s) => `${s.name}: ${s.fg} on ${s.bg} = ${s.ratio.toFixed(2)} (needs ${s.min})`);
    expect(bad).toEqual([]);
  });
});
