import { Deco, Drift, petal, spreadDrift, Strip, Svg } from "../../art/kit";
import { Sprig } from "../../art/parts";
import { NoCoverArt } from "../../art/Scenes";
import type { ThemeArt } from "../types";

// Grace: a church wedding in sage and dusty blue. Olive branches across the top and in the footer,
// doves, two intertwined rings, two candles, light rays, white petals, and in Fill an arched
// window with tracery around the photo.

const SAGE = "var(--site-deco-a)";
const BLUE = "var(--site-deco-b)";
const GOLD = "var(--site-deco-c)";

const dove = (
  <Svg viewBox="0 0 60 40" className="h-10 w-auto">
    <path
      d="M6 22c8-2 14-8 18-14 2 8 8 10 14 8-2 8-8 12-16 12 6 2 14 0 18-6-2 10-12 16-24 14-6-1-10-6-10-14Z"
      fill="#FFFFFF"
      stroke={BLUE}
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <circle cx="14" cy="18" r="1.1" fill={BLUE} />
    <path d="M4 20 0 18" stroke={GOLD} strokeWidth="1.6" strokeLinecap="round" />
  </Svg>
);

const rings = (
  <Svg viewBox="0 0 64 36" className="h-9 w-16">
    <circle cx="24" cy="20" r="13" fill="none" stroke={GOLD} strokeWidth="3" />
    <circle cx="40" cy="20" r="13" fill="none" stroke={BLUE} strokeWidth="3" />
    <path d="M32 9a13 13 0 0 1 0 22" fill="none" stroke={GOLD} strokeWidth="3" />
    <path d="M32 3l1.6 3.4 3.4 1.6-3.4 1.6L32 13l-1.6-3.4L27 8l3.4-1.6Z" fill={GOLD} />
  </Svg>
);

const candle = (
  <Svg viewBox="0 0 24 70" className="h-16 w-auto">
    <circle cx="12" cy="10" r="9" fill="#FDE68A" opacity=".5" />
    <path d="M12 2c3 5 4 8 0 11-4-3-3-6 0-11Z" fill="#E6A832" />
    <rect
      x="7"
      y="16"
      width="10"
      height="46"
      rx="2"
      fill="#FBF8F1"
      stroke={GOLD}
      strokeWidth="1.2"
    />
    <path d="M3 62h18v6H3Z" fill={GOLD} />
  </Svg>
);

const whitePetal = (i: number) => petal(i % 2 ? "#FFFFFF" : "#EDF0E9", BLUE);

const art: ThemeArt = {
  backdrop: (
    <Deco className="inset-0 opacity-30">
      <Svg viewBox="0 0 100 100" preserve="none" className="size-full">
        {[-40, -22, -6, 6, 22, 40].map((a) => (
          <path
            key={a}
            d={`M50 -4 L${50 + a * 2.4} 104 L${50 + a * 2.4 + 6} 104Z`}
            fill="#FFFFFF"
            opacity=".35"
          />
        ))}
      </Svg>
    </Deco>
  ),
  drift: <Drift items={spreadDrift(8, whitePetal, 16)} />,
  panelTop: (
    <Deco className="inset-x-0 top-0 h-16 overflow-hidden rounded-t-xl md:h-24">
      <Strip id="gr-olive" w={110} h={60} className="size-full">
        <path d="M0 14Q55 34 110 14" fill="none" stroke={SAGE} strokeWidth="1.8" />
        {[14, 36, 74, 96].map((x, i) => (
          <ellipse
            key={x}
            cx={x}
            cy={i % 2 ? 36 : 26}
            rx="9"
            ry="4.2"
            fill={SAGE}
            opacity=".85"
            transform={`rotate(${i % 2 ? 40 : -40} ${x} ${i % 2 ? 36 : 26})`}
          />
        ))}
        <circle cx="55" cy="32" r="3.4" fill={GOLD} />
      </Strip>
    </Deco>
  ),
  corners: (
    <>
      <Deco hideOnPhone className="bottom-4 left-6">
        <Sprig className="h-28 w-auto" />
      </Deco>
      <Deco hideOnPhone className="right-6 bottom-4">
        <Sprig className="h-28 w-auto" flip />
      </Deco>
    </>
  ),
  flank: { left: dove, right: <span className="block -scale-x-100">{dove}</span> },
  panelBottom: (
    <>
      <Deco hideOnPhone className="bottom-5 left-24">
        {candle}
      </Deco>
      <Deco hideOnPhone className="right-24 bottom-5">
        {candle}
      </Deco>
    </>
  ),
  fillFrame: (
    // The window's tracery: an arch of thin lines in the margin outside the photo.
    <Deco hideOnPhone className="inset-x-6 -top-4 flex justify-center">
      <Svg viewBox="0 0 300 40" className="h-10 w-full max-w-2xl">
        <path d="M6 40Q150-30 294 40" fill="none" stroke={GOLD} strokeWidth="1.6" />
        <path d="M30 40Q150-10 270 40" fill="none" stroke={BLUE} strokeWidth="1" />
        <path d="M150 4v10M146 9h8" stroke={GOLD} strokeWidth="1.6" />
      </Svg>
    </Deco>
  ),
  noCover: <NoCoverArt theme="grace" className="w-full" />,
  divider: (
    <div className="flex items-center gap-3">
      <span className="h-px w-24 bg-(--site-deco-a) md:w-40" />
      {rings}
      <span className="h-px w-24 bg-(--site-deco-a) md:w-40" />
    </div>
  ),
  footer: (
    <Svg viewBox="0 0 300 40" className="h-10 w-[min(340px,80vw)]">
      <path d="M10 30Q150-10 290 30" fill="none" stroke="#FBF8F1" strokeWidth="1.4" opacity=".7" />
      {[40, 80, 120, 180, 220, 260].map((x, i) => (
        <ellipse
          key={x}
          cx={x}
          cy={26 - Math.sin(((x - 10) / 280) * Math.PI) * 26 + 6}
          rx="9"
          ry="4"
          fill="#FBF8F1"
          opacity=".85"
          transform={`rotate(${i < 3 ? -30 : 30} ${x} 20)`}
        />
      ))}
    </Svg>
  ),
};

export default art;
