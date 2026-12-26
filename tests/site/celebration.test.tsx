// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WeddingSite } from "@/components/site/WeddingSite";
import { THEMES } from "@/modules/weddings/schema";
import type { PublicEvent, PublicWebsite } from "@/modules/website/public";
import { eventIconKey } from "@/modules/website/eventIcon";
import { THEME_LOOKS } from "@/modules/website/themes";
import { ART } from "./art";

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

const event = (over: Partial<PublicEvent> = {}): PublicEvent => ({
  name: "Haldi",
  type: "Haldi",
  date: "2027-02-13",
  time: "10:00",
  venueName: "Family home",
  address: "Madhapur",
  dressCode: "Yellow",
  isLiveNow: false,
  ...over,
});

const site = (
  wedding: Partial<PublicWebsite["wedding"]> = {},
  events: PublicEvent[] = [event()],
): PublicWebsite => ({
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
    ...wedding,
  },
  events,
});

const COVER = "/api/public/w/x/cover?v=1";
const states = {
  "no photo": site(),
  fill: site({ coverUrl: COVER, coverFit: "fill" }),
  fit: site({ coverUrl: COVER, coverFit: "fit" }),
} as const;

afterEach(cleanup);

describe.each(THEMES)("the %s celebration look", (theme) => {
  const draw = (s: PublicWebsite, props: object = {}) =>
    render(<WeddingSite site={s} theme={theme} art={ART[theme]} today="2027-01-01" {...props} />);

  it("is drawn in bands: hero, light and tinted sections, a footer that ends with the product line", () => {
    const { container } = draw(site({ galleryEnabled: true }));
    expect(container.querySelector("[data-hero-band]")).not.toBeNull();
    expect(container.querySelector("[data-hero-panel] h1")).not.toBeNull();
    const tones = [...container.querySelectorAll("[data-band]")].map((b) =>
      b.getAttribute("data-band"),
    );
    expect(tones).toEqual(["light", "tint", "light"]);
    const footer = container.querySelector("[data-footer-band]")!;
    expect(footer).toHaveTextContent("Made with Make My Marriage");
    expect(footer.lastElementChild).toHaveTextContent("Made with Make My Marriage");
  });

  it("shows an icon medallion on each event card, chosen from the event's name", () => {
    const names = [
      "Haldi",
      "Mehendi",
      "Sangeet",
      "Wedding (Muhurtham)",
      "Reception",
      "Church service",
      "Lunch",
    ];
    const { container } = draw(
      site(
        {},
        names.map((name) => event({ name })),
      ),
    );
    const cards = [...container.querySelectorAll("[data-event-card]")];
    expect(cards).toHaveLength(names.length);
    names.forEach((name, i) => {
      const icon = cards[i]!.querySelector("[data-event-icon]")!;
      expect(icon.getAttribute("data-event-icon")).toBe(eventIconKey(name));
      expect(icon.closest("[aria-hidden='true']")).not.toBeNull();
    });
    expect(
      [...container.querySelectorAll("[data-event-icon]")].map((i) =>
        i.getAttribute("data-event-icon"),
      ),
    ).toEqual(["haldi", "mehendi", "sangeet", "wedding", "reception", "church", "default"]);
  });

  it("gives an event with a live stream two columns, and draws nothing for what is missing", () => {
    const { container } = draw(
      site({}, [
        event({ name: "Muhurtham", youtubeEmbedUrl: "https://www.youtube.com/embed/abc" }),
        event({ name: "Reception", venueName: "", dressCode: undefined }),
      ]),
    );
    const [live, plain] = [...container.querySelectorAll("[data-event-card]")];
    expect(live!.className).toContain("md:col-span-2");
    expect(plain!.className).not.toContain("md:col-span-2");
    expect(plain!.querySelector("a[href]")).toBeNull();
    expect(plain!.textContent).not.toContain("Dress code");
    expect(screen.getAllByText("Watch live")).toHaveLength(1);
  });

  it.each(Object.entries(states))(
    "keeps every decoration off the photo and the names: %s",
    (_, s) => {
      const { container } = draw(s);
      const decos = [...container.querySelectorAll("[data-deco]")];
      expect(decos.length).toBeGreaterThan(0);
      const names = screen.getByRole("heading", { level: 1 });
      const photo = container.querySelector("[data-cover-frame], [data-fit-frame]");
      for (const d of decos) {
        expect(d, "hidden from assistive technology").toHaveAttribute("aria-hidden", "true");
        expect(d.className, "never catches a click").toContain("pointer-events-none");
        expect(d.contains(names)).toBe(false);
        expect(names.contains(d)).toBe(false);
        if (photo) {
          expect(photo.contains(d)).toBe(false);
          expect(d.contains(photo)).toBe(false);
        }
      }
      // Everything the hero's content draws is above the artwork (the content is positioned and
      // later in the page; the artwork is drawn first).
      const content = names.closest("[data-hero-panel] > div.relative")!;
      expect(content.className).toContain("z-10");
    },
  );

  it("drops the heavy pieces on phones and keeps the motion within its limits", () => {
    const { container } = draw(site({ coverUrl: COVER, coverFit: "fill" }));
    const items = [...container.querySelectorAll("[data-drift-item]")];
    expect(items.length).toBeLessThanOrEqual(12);
    const onPhone = items.filter((i) => !i.className.includes("max-md:hidden"));
    expect(onPhone.length).toBeLessThanOrEqual(6);
    for (const side of container.querySelectorAll("[data-hero-band] > [data-deco]")) {
      // The long pieces down the sides are not drawn under 768 px.
      if (side.className.includes("w-8") || side.className.includes("w-12")) {
        expect(side.className).toContain("max-md:hidden");
      }
    }
  });

  it("loads only its own artwork: no other theme's drawings are on the page", () => {
    const { container } = draw(site());
    const own = ART[theme];
    expect(own).toBeDefined();
    const ids = [...container.querySelectorAll("pattern[id], g[id]")].map((e) => e.id);
    const prefix = {
      kalyanam: "k-",
      jasmine: "j-",
      blush: "b-",
      studio: "s-",
      gopuram: "g-",
      mayuri: "m-",
      pushpa: "p-",
      grace: "gr-",
      linen: "l-",
    }[theme];
    for (const id of ids) {
      if (/^(k|j|b|s|g|m|p|gr|l)-/.test(id)) expect(id.startsWith(prefix), id).toBe(true);
    }
  });

  it("keeps the names and the optional lines working with the artwork", () => {
    draw(site({ blessingLine: "With the blessings of our elders" }));
    expect(screen.getByText("With the blessings of our elders")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/Radha &\s*Krishna/);
  });
});

describe("Studio's monogram", () => {
  const draw = (brideName: string, groomName: string) =>
    render(
      <WeddingSite
        site={site({ brideName, groomName })}
        theme="studio"
        art={ART.studio}
        today="2027-01-01"
      />,
    );

  it("shows the two initials in the hero and as the footer seal", () => {
    const { container } = draw("Radha", "Krishna");
    const marks = container.querySelectorAll("[data-monogram]");
    expect(marks).toHaveLength(2);
    expect(marks[0]).toHaveTextContent("R&K");
    expect(container.querySelector("[data-footer-band] [data-monogram]")).not.toBeNull();
    for (const m of marks) expect(m).toHaveAttribute("aria-hidden", "true");
  });

  it("is left out when either name has no letter", () => {
    expect(draw("Radha", "42").container.querySelector("[data-monogram]")).toBeNull();
    cleanup();
    expect(draw("---", "Krishna").container.querySelector("[data-monogram]")).toBeNull();
  });

  it("uses whole characters in other scripts", () => {
    const { container } = draw("రాధ", "कृष्ण");
    expect(container.querySelector("[data-monogram]")).toHaveTextContent("రా&कृ");
  });

  it("is not drawn by the other themes", () => {
    for (const theme of THEMES.filter((t) => t !== "studio")) {
      expect(ART[theme].monogram).toBeUndefined();
    }
  });
});

describe("the tokens", () => {
  it("give a theme a medallion for every kind of event and the bands it draws", () => {
    for (const theme of THEMES) {
      const c = THEME_LOOKS[theme].celebration;
      expect(Object.keys(c.medallions).sort()).toEqual(
        ["church", "default", "haldi", "mehendi", "reception", "sangeet", "wedding"].sort(),
      );
    }
  });
});
