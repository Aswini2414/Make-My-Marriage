import type { CSSProperties, ReactNode } from "react";
import type { ThemeArt } from "./themes/types";

// The bands the page is drawn in (7I): the hero band with its names panel, the light and tinted
// section bands, and the footer band. Everything theme-specific comes from the tokens and from
// the theme's art; nothing here names a theme.

const heroBackground: CSSProperties = {
  background:
    "radial-gradient(ellipse 60% 55% at 50% 8%, color-mix(in srgb, var(--site-hero-glow) 32%, transparent), transparent 70%), linear-gradient(165deg, var(--site-hero-from) 0%, var(--site-hero-via) 55%, var(--site-hero-to) 100%)",
};

/** The hero band: the theme's gradient and backdrop, with the names panel in the middle. */
export function HeroBand({ art, children }: { art: ThemeArt; children: ReactNode }) {
  return (
    <header
      data-hero-band
      className="relative isolate overflow-hidden px-3 py-6 sm:px-8 md:px-16 md:py-14"
      style={heroBackground}
    >
      {art.backdrop}
      {art.sides}
      {art.drift}
      <div
        data-hero-panel
        className="relative mx-auto w-full max-w-6xl rounded-xl border-2 border-(--site-deco-c) bg-(--site-page) text-(--site-text) shadow-[0_24px_60px_-20px_rgb(0_0_0/0.55)]"
      >
        {art.panelTop}
        {art.corners}
        <div className="relative z-10">{children}</div>
        {art.panelBottom}
      </div>
    </header>
  );
}

/** A full-width section band: light, or the theme's tinted colour. */
export function Band({
  tone,
  id,
  labelledBy,
  className = "",
  children,
}: {
  tone: "light" | "tint";
  id?: string;
  labelledBy?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      data-band={tone}
      className={`relative isolate overflow-hidden ${
        tone === "tint"
          ? "border-y border-(--site-accent)/30 bg-(--site-soft)"
          : "bg-(--site-light)"
      } ${className}`}
    >
      {children}
    </section>
  );
}

/** The footer band, ending with the product line. */
export function FooterBand({
  art,
  letters,
}: {
  art: ThemeArt;
  /** The couple's initials, for a theme that has a monogram seal. */
  letters: [string, string] | null;
}) {
  return (
    <footer
      data-footer-band
      className="relative isolate mt-auto overflow-hidden border-t-2 border-(--site-footer-rule) px-6 py-8 text-center text-(--site-footer-text) md:py-12"
      style={{
        background: "linear-gradient(180deg, var(--site-footer-from), var(--site-footer-to))",
      }}
    >
      <div className="mx-auto mb-3 flex justify-center">
        {letters && art.monogram ? art.monogram(letters, "seal") : art.footer}
      </div>
      <p className="text-xs">Made with Make My Marriage</p>
    </footer>
  );
}
