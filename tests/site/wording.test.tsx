// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ART } from "./art";
import { WeddingSite } from "@/components/site/WeddingSite";
import { THEMES, type Theme } from "@/modules/weddings/schema";
import type { PublicWebsite } from "@/modules/website/public";
import { LANGUAGES } from "@/modules/website/languages";
import { THEME_LOOKS } from "@/modules/website/themes";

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

const COVER = "/api/public/w/x/cover?v=1";

const site = (
  wedding: Partial<PublicWebsite["wedding"]> = {},
  dates = ["2027-02-13", "2027-02-14"],
): PublicWebsite => ({
  wedding: {
    brideName: "Radha",
    groomName: "Krishna",
    weddingDate: "2027-02-14",
    theme: "kalyanam",
    galleryEnabled: false,
    coverUrl: null,
    coverFocusX: 50,
    coverFocusY: 50,
    coverZoom: 1,
    coverFit: "fill",
    blessingLine: "",
    hostsLine: "",
    secondaryLanguage: null,
    secondaryNames: "",
    symbol: null,
    showCountdown: true,
    ...wedding,
  },
  events: dates.map((date, i) => ({
    name: i === 0 ? "Haldi" : "Muhurtham",
    type: "x",
    date,
    time: "10:00",
    venueName: "Hall",
    youtubeEmbedUrl: i === 1 ? "https://www.youtube-nocookie.com/embed/jfKfPfyJRdk" : undefined,
    isLiveNow: false,
  })),
});

afterEach(cleanup);
const TODAY = "2026-11-19";
const draw = (s: PublicWebsite, theme: Theme, today = TODAY) =>
  render(<WeddingSite site={s} theme={theme} art={ART[theme]} today={today} />);

describe.each(THEMES)("the %s theme: wording", (theme) => {
  it("renders nothing extra when the wording is empty (no sample text, no countdown text of its own)", () => {
    const { container } = draw(site({ symbol: "none", showCountdown: false }), theme);
    expect(container.querySelector("[data-symbol]")).toBeNull();
    expect(container.querySelector("[data-countdown]")).toBeNull();
    expect(container).not.toHaveTextContent(/blessings|Together with/);
    expect(container.querySelectorAll("[lang]")).toHaveLength(0);
  });

  it("shows the blessing, hosts, names in the language, the symbol and the countdown", () => {
    const { container } = draw(
      site({
        blessingLine: "With the blessings of our elders",
        hostsLine: "Together with their families",
        secondaryLanguage: "te",
        secondaryNames: "రాధ & కృష్ణ",
        symbol: "lotus",
      }),
      theme,
    );
    const body = container.textContent!;
    expect(body).toContain("With the blessings of our elders");
    expect(body).toContain("Together with their families");
    const names = screen.getByText("రాధ & కృష్ణ");
    expect(names).toHaveAttribute("lang", "te");
    expect(names).toHaveAttribute("dir", "ltr");
    expect(container.querySelector('[data-symbol="lotus"]')).not.toBeNull();
    expect(container.querySelector("[data-countdown]")).toHaveTextContent("86 days to go");
    // Order: blessing, then the names, then the hosts line.
    const h1 = screen.getByRole("heading", { level: 1 });
    const order = (a: Node, b: Node) =>
      !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(order(screen.getByText("With the blessings of our elders"), h1)).toBe(true);
    expect(order(h1, screen.getByText("Together with their families"))).toBe(true);
  });

  it("loads only the chosen language's font, and none when unset", () => {
    const none = draw(site(), theme).container.firstElementChild!;
    expect(none.className).not.toContain("font-script");
    cleanup();
    const ta = draw(site({ secondaryLanguage: "ta", secondaryNames: "ராதா & கிருஷ்ணா" }), theme)
      .container.firstElementChild!;
    expect(ta.className).toContain("font-script-telugu-test".replace("telugu", "tamil"));
    expect(ta.className.match(/font-script-/g)).toHaveLength(1);
  });

  it("shows the countdown only before the last event, and 'Today' on an event day", () => {
    const text = (today: string, over = {}) => {
      const { container } = draw(site(over), theme, today);
      const found = container.querySelector("[data-countdown]")?.textContent ?? null;
      cleanup();
      return found;
    };
    expect(text("2027-02-12")).toBe("1 day to go");
    expect(text("2027-02-13")).toBe("Today");
    expect(text("2027-02-14")).toBe("Today");
    expect(text("2027-02-15")).toBeNull();
    expect(text("2026-11-19", { showCountdown: false })).toBeNull();
  });

  it("uses the same wording in Fit with a cover, and never puts it on the photo", () => {
    const { container } = draw(
      site({
        coverUrl: COVER,
        coverFit: "fit",
        blessingLine: "Blessed",
        hostsLine: "Hosted by families",
        symbol: "lotus",
      }),
      theme,
    );
    const photo = container.querySelector("[data-cover-frame]")!;
    for (const part of [
      container.querySelector('[data-symbol="lotus"]'),
      screen.getByText("Blessed"),
      screen.getByText("Hosted by families"),
      container.querySelector("[data-countdown]"),
      screen.getByRole("heading", { level: 1 }),
    ]) {
      expect(part).not.toBeNull();
      expect(photo.contains(part)).toBe(false);
    }
  });

  it("keeps the symbol off the photo in Fill, and the photo unclipped in Fit", () => {
    const fill = draw(site({ coverUrl: COVER, symbol: "lotus" }), theme).container;
    const frame = fill.querySelector("[data-cover-frame]")!;
    expect(frame.contains(fill.querySelector('[data-symbol="lotus"]'))).toBe(false);
    cleanup();
    const fit = draw(site({ coverUrl: COVER, coverFit: "fit" }), theme).container;
    expect(fit.querySelector("[data-fill-shape]")).toBeNull();
    const card = fit.querySelector("[data-fit-frame]")!;
    expect(card.className).not.toMatch(/rounded-t-\[|clip-path/);
  });

  it("is never drawn in the footer", () => {
    const { container } = draw(site({ symbol: "lotus" }), theme);
    expect(container.querySelector("footer [data-symbol]")).toBeNull();
  });
});

describe("symbols on the page", () => {
  const symbolOf = (theme: Theme, over = {}) => {
    const { container } = draw(site(over), theme);
    const found = container.querySelector("[data-symbol]")?.getAttribute("data-symbol") ?? null;
    cleanup();
    return found;
  };

  it("draws each theme's own symbol while none is chosen", () => {
    for (const theme of ["kalyanam", "jasmine", "gopuram", "mayuri", "pushpa"] as const) {
      expect(symbolOf(theme)).toBe("ganesha");
    }
    for (const theme of ["studio", "blush", "linen"] as const) expect(symbolOf(theme)).toBeNull();
    expect(symbolOf("grace")).toBe("cross");
  });

  it("hides it for 'none', and shows a chosen one on any theme", () => {
    for (const theme of THEMES) expect(symbolOf(theme, { symbol: "none" })).toBeNull();
    expect(symbolOf("studio", { symbol: "ganesha" })).toBe("ganesha");
    expect(symbolOf("linen", { symbol: "dove" })).toBe("dove");
  });

  it("never draws Ganesha on Grace, even when one is saved", () => {
    expect(symbolOf("grace", { symbol: "ganesha" })).toBe("cross");
  });

  it("draws Gopuram's Ganesha without the halo arch", () => {
    const gopuram = draw(site(), "gopuram").container.querySelector('[data-symbol="ganesha"] svg')!;
    cleanup();
    const kalyanam = draw(site(), "kalyanam").container.querySelector(
      '[data-symbol="ganesha"] svg',
    )!;
    expect(gopuram.querySelectorAll("path").length).toBe(
      kalyanam.querySelectorAll("path").length - 2,
    );
  });
});

describe("shaped photos", () => {
  it("clips the photo only in Fill: arch, floral arch and window by theme", () => {
    const shapes = Object.fromEntries(
      THEMES.map((theme) => {
        const { container } = draw(site({ coverUrl: COVER }), theme);
        const shape = container.querySelector("[data-fill-shape]")?.getAttribute("data-fill-shape");
        cleanup();
        return [theme, shape ?? null];
      }),
    );
    for (const theme of THEMES) {
      const own = THEME_LOOKS[theme].fillShape;
      expect(shapes[theme]).toBe(THEME_LOOKS[theme].family === "traditional" ? own : null);
    }
    expect(shapes.gopuram).toBe("arch");
    expect(shapes.pushpa).toBe("floralArch");
    expect(shapes.grace).toBe("window");
  });
});

describe("languages on the page", () => {
  it("sets lang, dir and the chosen font for each of the thirteen languages", () => {
    for (const l of LANGUAGES) {
      const { container } = draw(
        site({ secondaryLanguage: l.code, secondaryNames: l.example }),
        "kalyanam",
      );
      const names = screen.getByText(l.example);
      expect(names).toHaveAttribute("lang", l.code);
      expect(names).toHaveAttribute("dir", l.dir);
      expect(names.style.fontFamily).toContain(`--font-script-${l.fontKey}`);
      expect(container.firstElementChild!.className).toContain(`font-script-${l.fontKey}-test`);
      cleanup();
    }
  });

  it("lays Urdu out right to left, with the ampersand inside the same paragraph", () => {
    draw(site({ secondaryLanguage: "ur", secondaryNames: "رادھا & کرشن" }), "kalyanam");
    const names = screen.getByText("رادھا & کرشن");
    expect(names).toHaveAttribute("dir", "rtl");
    expect(names.tagName).toBe("P");
  });

  it("gives a blessing in the chosen script that script's font, and leaves others alone", () => {
    draw(
      site({
        secondaryLanguage: "te",
        secondaryNames: "రాధ",
        blessingLine: "పెద్దల ఆశీస్సులతో",
        hostsLine: "With their families",
      }),
      "kalyanam",
    );
    const blessing = screen.getByText("పెద్దల ఆశీస్సులతో");
    expect(blessing).toHaveAttribute("lang", "te");
    expect(blessing.style.fontFamily).toContain("--font-script-telugu");
    expect(screen.getByText("With their families")).not.toHaveAttribute("lang");
  });
});
