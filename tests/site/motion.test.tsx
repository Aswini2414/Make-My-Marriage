// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { MotionGuard } from "@/components/site/MotionGuard";

afterEach(cleanup);

type Block = { head: string; body: string; parents: string[]; leaf: boolean };

/** Every `{ }` block of the CSS with its heading, its text and the headings it sits inside. */
function blocks(css: string): Block[] {
  const out: Block[] = [];
  const stack: { head: string; start: number; leaf: boolean; index: number }[] = [];
  let from = 0;
  for (let i = 0; i < css.length; i++) {
    if (css[i] === "{") {
      if (stack.length) stack[stack.length - 1]!.leaf = false;
      stack.push({ head: css.slice(from, i).trim(), start: i + 1, leaf: true, index: out.length });
      out.push({ head: "", body: "", parents: [], leaf: true });
      from = i + 1;
    } else if (css[i] === "}") {
      const top = stack.pop()!;
      out[top.index] = {
        head: top.head,
        body: css.slice(top.start, i),
        parents: stack.map((s) => s.head),
        leaf: top.leaf,
      };
      from = i + 1;
    } else if (css[i] === ";" && !stack.length) from = i + 1;
  }
  return out;
}

describe("the artwork's motion", () => {
  const css = readFileSync("app/globals.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

  it("runs only inside the no-preference media query, so reduced motion shows it still", () => {
    const animated = blocks(css).filter(
      (b) => b.leaf && /(^|[\s;])animation(-name)?\s*:/.test(b.body),
    );
    expect(animated.length).toBeGreaterThan(0);
    for (const b of animated) {
      expect(b.parents, b.head).toContain("@media (prefers-reduced-motion: no-preference)");
    }
  });

  it("moves things only with transform and opacity", () => {
    const steps = blocks(css).filter((b) =>
      b.parents.some((p) => /^@keyframes site-(fall|twinkle|sway)$/.test(p)),
    );
    expect(steps.length).toBeGreaterThanOrEqual(8);
    for (const b of steps) {
      const props = [...b.body.matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
      for (const p of props) expect(["transform", "opacity"], `${b.head}: ${p}`).toContain(p);
    }
  });

  it("can be switched off in the gallery and paused with the tab", () => {
    expect(css).toContain(".site:not(.motion-off) .site-drift");
    expect(css).toContain(".site[data-paused]");
    expect(css).toContain("animation-play-state: paused");
  });

  it("pauses while the tab is hidden and resumes when it is shown again", () => {
    const { container } = render(
      <div className="site">
        <MotionGuard />
      </div>,
    );
    const root = container.firstElementChild!;
    let hidden = false;
    Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
    expect(root).not.toHaveAttribute("data-paused");
    hidden = true;
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    expect(root).toHaveAttribute("data-paused");
    hidden = false;
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    expect(root).not.toHaveAttribute("data-paused");
  });
});
