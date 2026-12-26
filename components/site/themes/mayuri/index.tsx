import { Deco, Drift, petal, spreadDrift, Strip, Svg } from "../../art/kit";
import { BellString, RuleMark } from "../../art/parts";
import { NoCoverArt } from "../../art/Scenes";
import type { ThemeArt } from "../types";

// Mayuri: peacock colours, teal and emerald with magenta and gold. A border of peacock feathers
// and paisleys, strings of small gold bells, a feather sprig beside the names, jewel dividers.

const TEAL = "var(--site-deco-a)";
const MAGENTA = "var(--site-deco-b)";
const GOLD = "var(--site-deco-c)";

/** One peacock feather: a stem, a teal fan and the eye. */
function Feather({ className = "" }: { className?: string }) {
  return (
    <Svg viewBox="0 0 40 120" className={className}>
      <path d="M20 118C21 90 19 60 20 26" fill="none" stroke={TEAL} strokeWidth="1.6" />
      <path
        d="M20 90c-14-6-16-22-12-34M20 90c14-6 16-22 12-34M20 70c-12-6-14-18-10-28M20 70c12-6 14-18 10-28"
        fill="none"
        stroke={TEAL}
        strokeWidth="1"
        opacity=".7"
      />
      <ellipse cx="20" cy="22" rx="12" ry="18" fill={TEAL} />
      <ellipse cx="20" cy="22" rx="8" ry="13" fill="#1F7A4D" />
      <ellipse cx="20" cy="22" rx="5" ry="8" fill={MAGENTA} />
      <ellipse cx="20" cy="21" rx="2.4" ry="4" fill={GOLD} />
    </Svg>
  );
}

const paisleyBorder = (
  <Strip id="m-border" w={72} h={40} className="size-full">
    <path d="M0 6h72" stroke={GOLD} strokeWidth="1.4" />
    <path
      d="M18 12c10-2 16 6 12 14-4 6-12 4-12-2 0-4 4-6 6-4"
      fill="none"
      stroke={MAGENTA}
      strokeWidth="1.6"
    />
    <circle cx="23" cy="22" r="2" fill={GOLD} />
    <path
      d="M54 12c10-2 16 6 12 14-4 6-12 4-12-2 0-4 4-6 6-4"
      fill="none"
      stroke={TEAL}
      strokeWidth="1.6"
      transform="translate(-36 0)"
      opacity="0"
    />
    <ellipse cx="54" cy="22" rx="6" ry="9" fill={TEAL} opacity=".9" />
    <ellipse cx="54" cy="22" rx="3.4" ry="5.6" fill="#1F7A4D" />
    <ellipse cx="54" cy="22" rx="1.6" ry="3" fill={MAGENTA} />
  </Strip>
);

const feather = (i: number) => (i % 2 ? petal("#C8A24A") : petal("#A12B6A"));

const art: ThemeArt = {
  backdrop: (
    <>
      <Deco className="inset-x-0 top-0 h-10 opacity-90">{paisleyBorder}</Deco>
      <Deco className="inset-x-0 bottom-0 h-10 -scale-y-100 opacity-90">{paisleyBorder}</Deco>
    </>
  ),
  drift: <Drift items={spreadDrift(8, feather, 16)} />,
  panelTop: (
    <Deco className="inset-x-0 top-0 h-16 overflow-hidden rounded-t-xl md:h-24">
      <BellString id="m-bells" />
    </Deco>
  ),
  flank: {
    left: <Feather className="h-32 w-auto -rotate-12" />,
    right: <Feather className="h-32 w-auto rotate-12" />,
  },
  corners: (
    <>
      <Deco hideOnPhone className="-top-4 -left-4 h-24">
        <Feather className="h-full w-auto -rotate-45" />
      </Deco>
      <Deco hideOnPhone className="-top-4 -right-4 h-24">
        <Feather className="h-full w-auto rotate-45" />
      </Deco>
    </>
  ),
  noCover: <NoCoverArt theme="mayuri" className="w-full" />,
  divider: <RuleMark />,
  footer: <RuleMark />,
};

export default art;
