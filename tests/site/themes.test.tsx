// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WeddingSite } from "@/components/site/WeddingSite";
import { THEMES } from "@/modules/weddings/schema";
import type { PublicWebsite } from "@/modules/website/public";
import { THEME_LOOKS } from "@/modules/website/themes";
import { contrast } from "./contrast";

vi.mock("@/components/site/fonts", () => ({
  cormorant: { variable: "font-cormorant-test" },
  newsreader: { variable: "font-newsreader-test" },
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
    const { container } = render(<WeddingSite site={site} theme={theme} />);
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
    const mine = `font-${look.font}-test`;
    const other = look.font === "cormorant" ? "font-newsreader-test" : "font-cormorant-test";
    expect(root.className).toContain(mine);
    expect(root.className).not.toContain(other);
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
});
