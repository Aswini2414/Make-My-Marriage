// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { FitHero } from "@/components/site/FitHero";
import { cardStyle } from "@/modules/website/coverLayout";
import { THEME_LIST } from "@/modules/website/themes";

afterEach(cleanup);

const SRC = "/api/public/w/x/cover?v=1";
const PHOTOS = {
  tall: { width: 1500, height: 2000 },
  square: { width: 1200, height: 1200 },
  landscape: { width: 2000, height: 1125 },
  panorama: { width: 4000, height: 800 },
} as const;

function show(id: string, photo?: { width: number; height: number }) {
  const look = THEME_LIST.find((t) => t.id === id)!.look;
  const view = render(
    <FitHero src={SRC} couple="Radha & Krishna" date="14 February 2027" look={look} />,
  );
  const img = screen.getByRole("img", { name: "Radha & Krishna" });
  if (photo) {
    Object.defineProperty(img, "naturalWidth", { value: photo.width, configurable: true });
    Object.defineProperty(img, "naturalHeight", { value: photo.height, configurable: true });
    act(() => void fireEvent.load(img));
  }
  const hero = view.container.querySelector("[data-fit-hero]") as HTMLElement;
  return { hero, img, frame: hero.querySelector("[data-fit-frame]") as HTMLElement, view };
}

describe("the whole-photo hero, for every theme", () => {
  for (const { id, look } of THEME_LIST) {
    describe(id, () => {
      it("holds a clamped frame until the photo's size is known", () => {
        const { hero } = show(id);
        expect(hero).toHaveAttribute("data-layout", "clamped");
        expect(hero.style.getPropertyValue("--fit-desktop")).toBe("1.6");
      });

      it("splits a tall or square photo and clamps a wide one", () => {
        for (const [name, photo] of Object.entries(PHOTOS)) {
          cleanup();
          const { hero, frame } = show(id, photo);
          const split = name === "tall" || name === "square";
          expect(hero, name).toHaveAttribute("data-layout", split ? "split" : "clamped");
          expect(frame.className.includes("@3xl:w-(--fit-card-w)"), name).toBe(split);
          if (split) {
            expect(hero.style.getPropertyValue("--fit-card-w")).toBe(cardStyle(photo).width);
          }
        }
      });

      it("places the card on the theme's side", () => {
        const { hero, frame } = show(id, PHOTOS.tall);
        expect(hero).toHaveAttribute("data-side", look.photoSide);
        expect(frame.className.includes("@3xl:order-2")).toBe(look.photoSide === "right");
      });

      it("never puts the names on the photo and does not blur anything", () => {
        const { hero, frame, view } = show(id, PHOTOS.tall);
        const names = screen.getByRole("heading", { level: 1 });
        expect(frame.contains(names)).toBe(false);
        expect(frame.contains(screen.getByText("14 February 2027"))).toBe(false);
        expect(hero.querySelector("[data-fit-text]")!.contains(names)).toBe(true);
        expect(view.container.innerHTML).not.toMatch(/blur|backdrop|scale-125/);
        expect(view.container.querySelectorAll("img")).toHaveLength(1);
        // The hero image keeps its priority; the illustration is hidden from assistive technology.
        expect(screen.getByRole("img", { name: "Radha & Krishna" })).toHaveAttribute(
          "fetchpriority",
          "high",
        );
        for (const svg of hero.querySelectorAll("svg")) {
          expect(svg.closest("[aria-hidden='true']") ?? svg).toHaveAttribute("aria-hidden", "true");
        }
      });
    });
  }

  it("makes the names a plain paragraph in a preview, with no scroll cue", () => {
    const look = THEME_LIST[0]!.look;
    render(
      <FitHero src={SRC} couple="A & B" date="1 Jan" look={look} preview alt="A & B preview" />,
    );
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByRole("img", { name: "A & B preview" })).toBeInTheDocument();
  });
});
