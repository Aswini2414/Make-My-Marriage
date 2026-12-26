// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ART } from "./art";
import { WeddingSite } from "@/components/site/WeddingSite";
import { THEMES } from "@/modules/weddings/schema";
import type { PublicWebsite } from "@/modules/website/public";
import { THEME_LOOKS } from "@/modules/website/themes";
import { contrast } from "./contrast";

vi.mock("@/components/site/fonts", () => ({
  cormorant: { variable: "font-cormorant-test" },
  newsreader: { variable: "font-newsreader-test" },
  playfair: { variable: "font-playfair-test" },
  greatVibes: { variable: "font-great-vibes-test" },
}));
vi.mock("@/components/site/scriptFonts", () => ({
  SCRIPT_FONTS: new Proxy(
    {},
    { get: (_, key) => ({ variable: `font-script-${String(key)}-test` }) },
  ),
}));

const site: PublicWebsite = {
  wedding: {
    brideName: "Radha",
    groomName: "Krishna",
    weddingDate: "2027-02-14",
    theme: "kalyanam",
    galleryEnabled: false,
    coverUrl: null,
    coverFocusX: 50,
    coverFocusY: 35,
    coverZoom: 1,
    coverFit: "fill",
    blessingLine: "",
    hostsLine: "",
    secondaryLanguage: null,
    secondaryNames: "",
    symbol: null,
    showCountdown: true,
  },
  events: [
    {
      name: "Haldi",
      type: "Haldi",
      date: "2027-02-13",
      time: "10:00",
      venueName: "Family home",
      address: "Madhapur, Hyderabad",
      dressCode: "Yellow",
      mapLink: undefined,
      isLiveNow: false,
    },
  ],
};

afterEach(cleanup);

describe.each(THEMES)("the %s public site", (theme) => {
  const look = THEME_LOOKS[theme];
  const p = look.palette;

  it("renders the names, date and events with its own palette and font", () => {
    const { container } = render(<WeddingSite site={site} theme={theme} art={ART[theme]} />);
    const root = container.firstElementChild as HTMLElement;
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/Radha &\s*Krishna/);
    expect(screen.getByText("14 February 2027")).toBeInTheDocument();
    expect(screen.getByText("Haldi")).toBeInTheDocument();
    expect(root).toHaveAttribute("data-theme", theme);
    const vars = {
      "--site-page": p.page,
      "--site-text": p.text,
      "--site-accent": p.accent,
      "--site-secondary": p.secondary,
      "--site-soft": p.soft,
      "--site-accent-text": p.accentText,
      "--site-muted": p.muted,
      "--site-panel": p.panel,
      "--site-rule": p.rule,
    };
    for (const [name, value] of Object.entries(vars)) {
      expect(root.style.getPropertyValue(name)).toBe(value);
    }
    expect(root.style.getPropertyValue("--site-heading")).toBe(look.headingFont);
    const classes = {
      cormorant: "font-cormorant-test",
      newsreader: "font-newsreader-test",
      playfair: "font-playfair-test",
      greatVibes: "font-great-vibes-test",
    };
    for (const [font, name] of Object.entries(classes)) {
      if (font === look.font) expect(root.className).toContain(name);
      else expect(root.className).not.toContain(name);
    }
  });

  it("passes AA contrast for its text, headings and buttons", () => {
    for (const bg of [p.page, p.soft, p.panel]) {
      expect(contrast(p.text, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.muted, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.accentText, bg)).toBeGreaterThanOrEqual(4.5);
    }
    // "Live now" badge and the play button: page-coloured text on a text-coloured fill.
    expect(contrast(p.page, p.text)).toBeGreaterThanOrEqual(4.5);
  });

  const cover = (coverFit: "fill" | "fit"): PublicWebsite => ({
    ...site,
    wedding: { ...site.wedding, coverUrl: "/api/public/w/x/cover?v=1", coverFit },
  });

  it("draws the names in the theme's own text colour on its page colour when the whole photo shows", () => {
    // In fit the hero text sits on the page, not the photo: text and muted on page, AA.
    const { container } = render(
      <WeddingSite site={cover("fit")} theme={theme} art={ART[theme]} />,
    );
    const frame = container.querySelector("[data-cover-frame]")!;
    const names = screen.getByRole("heading", { level: 1 });
    expect(frame.contains(names)).toBe(false);
    // Nothing between the page colour and the names paints another colour.
    for (let el: HTMLElement | null = names; el && el !== container; el = el.parentElement) {
      expect(el.className, el.tagName).not.toMatch(/\bbg-\(--site-text\)/);
    }
    expect(contrast(p.text, p.page)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.muted, p.page)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.accentText, p.page)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps the light-on-wash text of fill readable: a deep wash of the text colour", () => {
    const { container } = render(
      <WeddingSite site={cover("fill")} theme={theme} art={ART[theme]} />,
    );
    expect(container.querySelector("[data-cover-fit]")).toBeNull();
    expect(contrast(p.page, p.text)).toBeGreaterThanOrEqual(4.5);
    const wash = (hex: string, over: string, alpha: number) =>
      "#" +
      [1, 3, 5]
        .map((i) =>
          Math.round(
            parseInt(hex.slice(i, i + 2), 16) * alpha +
              parseInt(over.slice(i, i + 2), 16) * (1 - alpha),
          )
            .toString(16)
            .padStart(2, "0"),
        )
        .join("");
    // Only the traditional family puts text on the photo (the modern one keeps it beside). Light
    // text over the text colour at 80% or more passes even over a pure white photo.
    if (look.family === "traditional") {
      expect(container.innerHTML).toContain("via-(--site-text)/80");
      expect(contrast(p.page, wash(p.text, "#ffffff", 0.8))).toBeGreaterThanOrEqual(4.5);
    }
  });
});
