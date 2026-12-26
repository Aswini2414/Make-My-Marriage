// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SiteMessage } from "@/components/site/SiteMessage";
import { LiveStream } from "@/components/site/LiveStream";
import { eventMapUrl } from "@/components/site/parts";
import { ART } from "./art";
import { WeddingSite } from "@/components/site/WeddingSite";
import { formatEventWhen } from "@/lib/dates";
import type { PublicEvent, PublicWebsite } from "@/modules/website/public";
import { THEMES } from "@/modules/weddings/schema";
import { THEME_LOOKS } from "@/modules/website/themes";

// The public website's pages. Data is passed in: no API, no network. next/font only works inside
// Next's build, so the font module is replaced.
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

const EMBED = "https://www.youtube-nocookie.com/embed/jfKfPfyJRdk";

const event = (extra: Partial<PublicEvent> = {}): PublicEvent => ({
  name: "Haldi",
  type: "Haldi",
  date: "2027-02-13",
  time: "10:00",
  venueName: "Family home",
  address: "Madhapur, Hyderabad",
  dressCode: "Yellow and pastel",
  mapLink: "https://maps.google.com/?q=home",
  isLiveNow: false,
  ...extra,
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

afterEach(cleanup);

const text = () => document.body.textContent ?? "";

describe.each(THEMES)("the %s theme", (theme) => {
  it("shows the names, date, events and the one welcome line", () => {
    render(
      <WeddingSite
        site={site({}, [event(), event({ name: "Reception" })])}
        theme={theme}
        art={ART[theme]}
      />,
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/Radha &\s*Krishna/);
    expect(screen.getByText("14 February 2027")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "Haldi" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "Reception" })).toBeInTheDocument();
    expect(screen.getAllByText("We would love to celebrate with you")).toHaveLength(1);
    expect(screen.getAllByText("Sat 13 Feb 2027, 10:00 AM")).toHaveLength(2);
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(screen.getByRole("contentinfo")).toHaveTextContent("Made with Make My Marriage");
    expect(document.querySelector(`[data-theme="${theme}"]`)).not.toBeNull();
    // Decorative drawings are hidden from screen readers.
    for (const svg of document.querySelectorAll("svg")) {
      expect(svg.closest("[aria-hidden='true']")).not.toBeNull();
    }
  });

  it("describes the cover photo by the couple's names and loads it first", () => {
    render(
      <WeddingSite
        site={site({ coverUrl: "/api/public/w/x/cover?v=1" })}
        theme={theme}
        art={ART[theme]}
      />,
    );
    const img = screen.getByRole("img", { name: "Radha & Krishna" });
    expect(img).toHaveAttribute("src", "/api/public/w/x/cover?v=1");
    expect(img).toHaveAttribute("width");
    expect(img).toHaveAttribute("height");
    expect(img).toHaveAttribute("fetchpriority", "high");
  });

  it("frames the cover as the couple chose, through the shared CoverImage", () => {
    const framed = site({
      coverUrl: "/api/public/w/x/cover?v=1",
      coverFocusX: 30,
      coverFocusY: 70,
      coverZoom: 2,
    });
    const { container } = render(<WeddingSite site={framed} theme={theme} art={ART[theme]} />);
    const img = screen.getByRole("img", { name: "Radha & Krishna" });
    expect(img).toHaveClass("object-cover");
    expect(img.style.objectPosition).toBe("30% 70%");
    expect(img.style.transformOrigin).toBe("30% 70%");
    expect(img.style.transform).toBe("scale(2)");
    // The wrapper clips the enlarged photo, and the page reserves the hero's shape by CSS.
    expect(img.parentElement).toHaveAttribute("data-cover-frame");
    expect(img.parentElement).toHaveClass("overflow-hidden");
    const root = container.firstElementChild as HTMLElement;
    const family = THEME_LOOKS[theme].family;
    expect(root.style.getPropertyValue("--cover-phone")).toBe(
      family === "modern" ? "1 / 1" : "9 / 19",
    );
    expect(root.style.getPropertyValue("--cover-desktop")).toBe(
      family === "modern" ? "7 / 6" : "16 / 9",
    );
  });

  it("uses the defaults for a site that was never framed", () => {
    render(
      <WeddingSite
        site={site({ coverUrl: "/api/public/w/x/cover?v=1" })}
        theme={theme}
        art={ART[theme]}
      />,
    );
    const img = screen.getByRole("img", { name: "Radha & Krishna" });
    expect(img.style.objectPosition).toBe("50% 35%");
    expect(img.style.transform).toBe("");
  });

  describe("showing the whole photo (fit)", () => {
    const COVER = "/api/public/w/x/cover?v=1";
    const fitSite = () => site({ coverUrl: COVER, coverFit: "fit" });

    it("draws the whole photo with one image and no blur, whatever the theme", () => {
      const { container } = render(<WeddingSite site={fitSite()} theme={theme} art={ART[theme]} />);
      const photo = screen.getByRole("img", { name: "Radha & Krishna" });
      expect(photo).toHaveAttribute("src", COVER);
      expect(photo).not.toHaveClass("object-cover");
      // Its box is the whole frame (nothing moves when it loads); scale-down draws the photo
      // inside it, centred and never enlarged.
      expect(photo).toHaveClass("size-full", "object-scale-down");
      expect(photo.style.transform).toBe("");
      expect(photo.closest("[data-cover-frame]")).toHaveAttribute("data-cover-fit", "fit");
      // No blur layer, no scaled copy, no wash: the one photo is the only image on the page.
      expect(container.querySelector("[data-cover-backdrop]")).toBeNull();
      expect(container.innerHTML).not.toMatch(/blur|scale-125|backdrop/);
      expect(container.querySelectorAll("img")).toHaveLength(1);
      expect(container.querySelectorAll(`[src="${COVER}"]`)).toHaveLength(1);
      // The hero image keeps its loading priority and explicit size.
      expect(photo).toHaveAttribute("fetchpriority", "high");
      expect(photo).toHaveAttribute("width", "1600");
      expect(photo).toHaveAttribute("height", "1067");
      expect(container.querySelectorAll("img[fetchpriority]")).toHaveLength(1);
      expect(screen.getAllByRole("img")).toHaveLength(1);
    });

    it("puts the photo on the theme's side, in the theme's frame, with a hidden illustration", () => {
      const { container } = render(<WeddingSite site={fitSite()} theme={theme} art={ART[theme]} />);
      const hero = container.querySelector("[data-fit-hero]")!;
      const look = THEME_LOOKS[theme];
      expect(hero).toHaveAttribute("data-side", look.photoSide);
      const frame = hero.querySelector("[data-fit-frame]")!;
      if (look.frame === "hairline") {
        expect(frame.className).toContain("border-(--site-rule)");
        expect(frame.className).not.toContain("border-(--site-accent)");
      } else {
        expect(frame.className).toContain("border-(--site-accent)");
        expect(frame.className).toContain("@3xl:p-2");
      }
      // On the right the card is placed second; on the left it keeps its place.
      expect(frame.className.includes("@3xl:order-2")).toBe(false); // layout unknown: not split yet
      // The illustration is decorative.
      const art = hero.querySelector("[data-fit-text] svg, [data-fit-text] span[aria-hidden]")!;
      expect(art.closest("[aria-hidden='true']") ?? art).toHaveAttribute("aria-hidden", "true");
    });

    it("never puts the names or the date on the photo", () => {
      const { container } = render(<WeddingSite site={fitSite()} theme={theme} art={ART[theme]} />);
      const frame = container.querySelector("[data-cover-frame]")!;
      const names = screen.getByRole("heading", { level: 1 });
      expect(frame.contains(names)).toBe(false);
      expect(frame.contains(screen.getByText("14 February 2027"))).toBe(false);
      // Nothing is laid over the photo's block: only the photo.
      expect([...frame.parentElement!.children]).toEqual([frame]);
      const card = frame.closest("[data-fit-frame]")!;
      expect(card.contains(names)).toBe(false);
      expect(card.contains(screen.getByText("14 February 2027"))).toBe(false);
      // Reading order matches the look: the photo comes before the names in the markup too.
      expect(frame.compareDocumentPosition(names) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("keeps fill's overlay layout when the mode is fill", () => {
      const { container } = render(
        <WeddingSite site={site({ coverUrl: COVER })} theme={theme} art={ART[theme]} />,
      );
      expect(container.querySelector("[data-cover-backdrop]")).toBeNull();
      const photo = screen.getByRole("img", { name: "Radha & Krishna" });
      expect(photo).toHaveClass("object-cover");
      const family = THEME_LOOKS[theme].family;
      if (family === "traditional") {
        // The names are on the photo, under a deep wash.
        const header = photo.closest("header")!;
        expect(header.contains(screen.getByRole("heading", { level: 1 }))).toBe(true);
        expect(
          header.querySelector(".from-\\(--site-text\\)\\/90.via-\\(--site-text\\)\\/80"),
        ).not.toBeNull();
      }
    });

    it("treats an unknown mode as fill", () => {
      render(
        <WeddingSite
          site={site({ coverUrl: COVER, coverFit: "cover" as unknown as "fill" })}
          theme={theme}
          art={ART[theme]}
        />,
      );
      expect(screen.getByRole("img", { name: "Radha & Krishna" })).toHaveClass("object-cover");
    });
  });

  it("draws a scene instead when there is no cover photo", () => {
    render(<WeddingSite site={site()} theme={theme} art={ART[theme]} />);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("copes with missing dress code, address, map link and venue", () => {
    const bare = event({ dressCode: undefined, address: undefined, mapLink: undefined });
    render(
      <WeddingSite site={site({}, [{ ...bare, venueName: "" }])} theme={theme} art={ART[theme]} />,
    );
    expect(text()).not.toContain("Dress code");
    expect(screen.queryByRole("link", { name: /Open in Maps/ })).not.toBeInTheDocument();
    expect(text()).not.toMatch(/undefined|null/);
  });

  // jsdom has no layout, so this pins the class that lets one very long word wrap.
  it("lets a very long name or event name wrap instead of widening the page", () => {
    const long = "W".repeat(60);
    render(
      <WeddingSite
        site={site({ groomName: long }, [event({ name: long })])}
        theme={theme}
        art={ART[theme]}
      />,
    );
    for (const level of [1, 3]) {
      const heading = screen.getByRole("heading", { level });
      expect(heading).toHaveClass("[overflow-wrap:anywhere]", "max-w-full");
      expect(heading).not.toHaveClass("break-words");
    }
  });

  it("never stacks two dividers when there are no events", () => {
    render(
      <WeddingSite site={site({ galleryEnabled: true }, [])} theme={theme} art={ART[theme]} />,
    );
    const dividers = document.querySelectorAll("main > div[aria-hidden='true']");
    expect(dividers.length).toBeLessThanOrEqual(1);
  });

  it("shows the gallery section only when the gallery is on", () => {
    const { unmount } = render(<WeddingSite site={site()} theme={theme} art={ART[theme]} />);
    expect(screen.queryByRole("heading", { name: "Photo gallery" })).not.toBeInTheDocument();
    unmount();
    render(<WeddingSite site={site({ galleryEnabled: true })} theme={theme} art={ART[theme]} />);
    expect(screen.getByRole("heading", { name: "Photo gallery" })).toBeInTheDocument();
  });

  it("shows Watch live only under an event with a link, loading nothing until a click", async () => {
    const user = userEvent.setup();
    render(
      <WeddingSite
        site={site({}, [event(), event({ name: "Muhurtham", youtubeEmbedUrl: EMBED })])}
        theme={theme}
        art={ART[theme]}
      />,
    );
    expect(screen.getAllByText("Watch live")).toHaveLength(1);
    expect(screen.getByText("Can't be there? Watch the ceremony live.")).toBeInTheDocument();
    expect(document.querySelector("iframe")).toBeNull();
    expect(text()).not.toContain("Live now");
    await user.click(screen.getByRole("button", { name: /Play the live stream/ }));
    const frame = document.querySelector("iframe")!;
    expect(new URL(frame.src).host).toBe("www.youtube-nocookie.com");
    expect(frame.src).toBe(`${EMBED}?autoplay=1`);
    expect(frame).toHaveAttribute("title", "Muhurtham of Radha & Krishna");
    expect(frame).toHaveAttribute("allowfullscreen");
    expect(frame).toHaveAttribute("loading", "lazy");
    expect(frame).toHaveFocus();
  });
});

describe("the live badge, the banner and links", () => {
  it("says Live now during the event", () => {
    render(
      <WeddingSite
        site={site({}, [event({ youtubeEmbedUrl: EMBED, isLiveNow: true })])}
        theme="kalyanam"
        art={ART.kalyanam}
      />,
    );
    expect(screen.getByText("Live now")).toBeInTheDocument();
  });

  it("never puts any other address in a player", () => {
    for (const bad of [
      "https://www.youtube.com/embed/jfKfPfyJRdk",
      "https://www.youtube-nocookie.com.evil.com/embed/jfKfPfyJRdk",
      `${EMBED}"><script>`,
      "javascript:alert(1)",
    ]) {
      const { container, unmount } = render(<LiveStream embedUrl={bad} title="x" />);
      expect(container, bad).toBeEmptyDOMElement();
      unmount();
    }
  });

  it("opens the event's map link in a new tab, safely", () => {
    render(<WeddingSite site={site()} theme="studio" art={ART.studio} />);
    const link = screen.getByRole("link", { name: /Open in Maps: Haldi/ });
    expect(link).toHaveAttribute("href", "https://maps.google.com/?q=home");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("searches Google Maps for the venue when there is no map link", () => {
    const url = new URL(eventMapUrl(event({ mapLink: undefined }))!);
    expect(url.origin + url.pathname).toBe("https://www.google.com/maps/search/");
    expect(url.searchParams.get("query")).toBe("family home, madhapur, hyderabad");
  });

  it("shows the preview banner with a way back, only in preview", () => {
    const { unmount } = render(<WeddingSite site={site()} theme="blush" art={ART.blush} />);
    expect(screen.queryByText("Preview, not published")).not.toBeInTheDocument();
    unmount();
    render(<WeddingSite site={site()} theme="blush" art={ART.blush} preview />);
    const banner = screen.getByText("Preview, not published").parentElement!;
    expect(within(banner).getByRole("link", { name: "Back to Website" })).toHaveAttribute(
      "href",
      "/website",
    );
  });

  it("formats an event's date and time", () => {
    expect(formatEventWhen("2027-02-14", "19:05")).toBe("Sun 14 Feb 2027, 7:05 PM");
    expect(formatEventWhen("2027-02-14", "00:00")).toBe("Sun 14 Feb 2027, 12:00 AM");
  });

  it("has a calm message page", () => {
    render(<SiteMessage>This wedding site isn&apos;t available right now.</SiteMessage>);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "This wedding site isn't available right now.",
    );
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
