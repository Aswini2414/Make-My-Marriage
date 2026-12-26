import { Deco, Drift, spreadDrift, sparkle, Strip, Svg } from "../../art/kit";
import { NoCoverArt } from "../../art/Scenes";
import { Sprig } from "../../art/parts";
import type { ThemeArt } from "../types";

// Studio: gold on deep emerald. A monogram of the initials in a double gold ring, art-deco fans
// across the hero, a gold foil frame with corner pieces, an arch of light, eucalyptus sprigs, gold
// confetti and stars, and the monogram as a seal in the footer.

const EMERALD = "var(--site-deco-a)";
const GOLD = "var(--site-deco-b)";
const LIGHT = "var(--site-deco-c)";

function Monogram({ letters, size }: { letters: [string, string]; size: number }) {
  return (
    <div
      aria-hidden="true"
      data-monogram
      style={{ width: size, height: size }}
      className="relative mx-auto flex items-center justify-center"
    >
      <Svg viewBox="0 0 100 100" className="absolute inset-0 size-full">
        <circle cx="50" cy="50" r="47" fill={EMERALD} />
        <circle cx="50" cy="50" r="47" fill="none" stroke={GOLD} strokeWidth="2" />
        <circle cx="50" cy="50" r="42" fill="none" stroke={LIGHT} strokeWidth="1" />
        {[10, 90].map((x) => (
          <path
            key={x}
            d={`M${x} 50l1.6 3.4 3.4 1.6-3.4 1.6L${x} 60l-1.6-3.4L${x - 3.4} 55l3.4-1.6Z`}
            fill={GOLD}
            transform={x === 10 ? "translate(0 -5)" : "translate(-2 -5)"}
          />
        ))}
      </Svg>
      <span
        aria-hidden="true"
        style={{ fontSize: size * 0.3, color: "#F1D98A" }}
        className="relative [font-family:var(--site-heading)] leading-none"
      >
        {letters[0]}
        <span style={{ color: "#D4AF37" }}>&amp;</span>
        {letters[1]}
      </span>
    </div>
  );
}

/** One piece of corner foil: two gold strokes meeting at the corner, with a small diamond. */
const foil = (cls: string, flip: string) => (
  <Deco hideOnPhone className={`${cls} size-16 ${flip}`}>
    <Svg viewBox="0 0 64 64" className="size-full">
      <path d="M2 60V2h58" fill="none" stroke={GOLD} strokeWidth="2" />
      <path d="M9 56V9h47" fill="none" stroke={LIGHT} strokeWidth="1" />
      <path d="M2 2l9 9" stroke={GOLD} strokeWidth="1.6" />
      <path d="M14 14l4 4-4 4-4-4Z" fill={GOLD} />
    </Svg>
  </Deco>
);

const confetti = (i: number) =>
  i % 3 === 0 ? (
    sparkle("#D4AF37")
  ) : (
    <svg viewBox="0 0 10 10" className="size-full">
      <rect
        width="6"
        height="10"
        rx="1"
        fill={i % 3 ? "#F1D98A" : "#D4AF37"}
        transform={`rotate(${i * 25} 5 5)`}
      />
    </svg>
  );

const art: ThemeArt = {
  backdrop: (
    <>
      {/* The rising arch of light behind the photo and names. */}
      <Deco className="inset-x-0 bottom-0 flex justify-center">
        <Svg viewBox="0 0 400 300" className="h-[70%] w-[min(900px,100%)] opacity-40">
          <path
            d="M20 300V170a180 160 0 0 1 360 0v130Z"
            fill="none"
            stroke={GOLD}
            strokeWidth="1.4"
          />
          <path
            d="M60 300V176a140 124 0 0 1 280 0v124Z"
            fill="none"
            stroke={LIGHT}
            strokeWidth="1"
          />
        </Svg>
      </Deco>
      {/* Art-deco fans, repeated across the band. */}
      <Deco className="inset-x-0 top-0 h-40 opacity-[0.22]">
        <Strip id="s-fans" w={80} h={40} className="size-full">
          <path d="M0 40a40 40 0 0 1 80 0" fill="none" stroke={GOLD} strokeWidth="1.2" />
          <path
            d="M14 40a26 26 0 0 1 52 0M26 40a14 14 0 0 1 28 0"
            fill="none"
            stroke={GOLD}
            strokeWidth="1"
          />
          <path d="M40 0v40M20 6l10 34M60 6 50 40" stroke={GOLD} strokeWidth=".8" />
        </Strip>
      </Deco>
    </>
  ),
  drift: <Drift items={spreadDrift(10, confetti, 14)} />,
  sides: (
    <>
      <Deco hideOnPhone className="bottom-6 left-3">
        <Sprig className="h-40 w-auto" />
      </Deco>
      <Deco hideOnPhone className="right-3 bottom-6">
        <Sprig className="h-40 w-auto" flip />
      </Deco>
    </>
  ),
  panelTop: (
    <Deco className="inset-x-0 top-0 h-16 md:h-24">
      <Svg viewBox="0 0 400 60" preserve="xMidYMid meet" className="size-full">
        <path d="M0 30h170M230 30h170" stroke={GOLD} strokeWidth="1.2" />
        <path d="M200 14l16 16-16 16-16-16Z" fill="none" stroke={GOLD} strokeWidth="1.6" />
        <path d="M200 22l8 8-8 8-8-8Z" fill={GOLD} />
      </Svg>
    </Deco>
  ),
  corners: (
    <>
      {foil("top-2 left-2", "")}
      {foil("top-2 right-2", "-scale-x-100")}
      {foil("bottom-2 left-2", "-scale-y-100")}
      {foil("right-2 bottom-2", "rotate-180")}
    </>
  ),
  monogram: (letters, where) => <Monogram letters={letters} size={where === "hero" ? 96 : 64} />,
  noCover: <NoCoverArt theme="studio" className="w-full" />,
  divider: (
    <Svg viewBox="0 0 360 20" className="h-5 w-[min(360px,80vw)]">
      <path d="M0 10h160M200 10h160" stroke={GOLD} strokeWidth="1" />
      <path d="M180 2l8 8-8 8-8-8Z" fill={GOLD} />
    </Svg>
  ),
  footer: (
    <Svg viewBox="0 0 360 20" className="h-5 w-[min(360px,80vw)]">
      <path d="M0 10h160M200 10h160" stroke={GOLD} strokeWidth="1" />
      <path d="M180 2l8 8-8 8-8-8Z" fill={GOLD} />
    </Svg>
  ),
};

export default art;
