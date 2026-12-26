import { Deco, Drift, petal, Strip, spreadDrift, sparkle, Svg } from "../../art/kit";
import { NoCoverArt } from "../../art/Scenes";
import type { ThemeArt } from "../types";

// Blush: soft watercolour. Peonies, roses and eucalyptus in the hero's corners, a wreath of
// leaves above the names, ribbon-bow dividers, falling petals and gold sparkles, a bouquet in the
// footer.

const ROSE = "var(--site-deco-a)";
const PEACH = "var(--site-deco-b)";
const GOLD = "var(--site-deco-c)";
const SAGE = "#8EAD8B";
const DEEP_SAGE = "#6D8F6B";
const CREAM = "#FCE6E2";

/** A corner bouquet. The inner flowers and the second leaf are left out on phones. */
function Bouquet({ className = "" }: { className?: string }) {
  return (
    <Svg viewBox="0 0 120 120" className={className}>
      <path d="M92 14c20-10 34 4 20 18-12 10-30-4-20-18Z" fill={SAGE} opacity=".85" />
      <path d="M14 92c-10 20 4 34 18 20 10-12-4-30-18-20Z" fill={SAGE} opacity=".85" />
      <g className="max-md:hidden">
        <path d="M72 6C86-6 102 4 90 18 78 28 62 16 72 6Z" fill={DEEP_SAGE} opacity=".7" />
        <path d="M6 72C-6 86 4 102 18 90 28 78 16 62 6 72Z" fill={DEEP_SAGE} opacity=".7" />
        <circle cx="80" cy="42" r="13" fill={PEACH} opacity=".9" />
        <circle cx="80" cy="42" r="6.5" fill={ROSE} opacity=".65" />
        <circle cx="42" cy="80" r="12" fill="#F2B8C2" opacity=".9" />
      </g>
      <circle cx="42" cy="40" r="32" fill={CREAM} />
      <circle cx="58" cy="28" r="22" fill={PEACH} opacity=".75" />
      <circle cx="26" cy="58" r="20" fill="#F2B8C2" opacity=".88" />
      <path d="M22 22c16-16 38-6 32 16-8 18-32 14-32-16Z" fill={ROSE} opacity=".55" />
      <circle cx="40" cy="38" r="4.5" fill={GOLD} opacity=".85" />
    </Svg>
  );
}

const corner = (cls: string, flip: string, size: string) => (
  <Deco className={`${cls} ${size} ${flip}`}>
    <Bouquet className="size-full" />
  </Deco>
);

const petalOf = (i: number) => petal(["#FCE6E2", "#F4A28C", "#F2B8C2", "#FFFFFF"][i % 4]!);

const art: ThemeArt = {
  backdrop: (
    <Deco className="inset-0">
      <Svg viewBox="0 0 100 100" preserve="none" className="size-full">
        <circle cx="12" cy="92" r="30" fill={GOLD} opacity=".12" />
        <circle cx="90" cy="10" r="26" fill="#FFFFFF" opacity=".1" />
      </Svg>
    </Deco>
  ),
  drift: (
    <Drift
      items={[
        ...spreadDrift(8, petalOf, 18),
        ...spreadDrift(2, () => sparkle("#D4AF37"), 14).map((d, i) => ({
          ...d,
          x: 20 + i * 60,
          y: 70 - i * 40,
        })),
      ]}
    />
  ),
  panelTop: (
    <Deco className="inset-x-0 top-0 h-16 overflow-hidden rounded-t-xl md:h-24">
      <Strip id="b-top" w={120} h={96} className="size-full">
        <path d="M0 10Q60 50 120 10" fill="none" stroke={DEEP_SAGE} strokeWidth="1.8" />
        <path
          d="M30 28c-10 4-14 12-12 20 10-2 14-10 12-20ZM90 28c10 4 14 12 12 20-10-2-14-10-12-20Z"
          fill={SAGE}
          opacity=".9"
        />
        <circle cx="60" cy="40" r="12" fill={CREAM} stroke={PEACH} strokeWidth="1.2" />
        <circle cx="60" cy="40" r="6" fill={ROSE} opacity=".7" />
        <circle cx="60" cy="40" r="2" fill={GOLD} />
      </Strip>
    </Deco>
  ),
  corners: (
    <>
      {corner("-top-5 -left-5 md:-top-8 md:-left-8", "", "size-24 md:size-40")}
      {corner("-top-5 -right-5 md:-top-8 md:-right-8", "-scale-x-100", "size-24 md:size-40")}
      {corner("-bottom-5 -left-5 md:-bottom-8 md:-left-8", "-scale-y-100", "size-24 md:size-40")}
      {corner("-right-5 -bottom-5 md:-right-8 md:-bottom-8", "rotate-180", "size-24 md:size-40")}
    </>
  ),
  fillFrame: (
    <Deco hideOnPhone className="-top-2 -left-2 size-16">
      <Bouquet className="size-full" />
    </Deco>
  ),
  noCover: <NoCoverArt theme="blush" className="w-full" />,
  divider: (
    <Svg viewBox="0 0 300 36" className="h-9 w-[min(300px,70vw)]">
      <path d="M0 18h108M192 18h108" stroke={GOLD} strokeWidth="1.5" strokeDasharray="2 4" />
      <path
        d="M150 18C132 2 116 10 128 22c8 6 18-2 22-4ZM150 18c18-16 34-8 22 4-8 6-18-2-22-4Z"
        fill={PEACH}
        stroke={ROSE}
        strokeWidth="1.4"
      />
      <path d="M148 19 134 34M152 19l14 15" stroke={ROSE} strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="150" cy="18" r="4" fill={GOLD} />
    </Svg>
  ),
  card: (
    <Svg viewBox="0 0 40 40" className="size-full">
      <circle cx="30" cy="10" r="14" fill={CREAM} />
      <path d="M22 8c8-8 18-2 15 7-4 6-16 4-15-7Z" fill={ROSE} opacity=".55" />
      <path d="M6 14c-4 4-2 12 4 12 2-6 0-10-4-12Z" fill={SAGE} />
      <circle cx="30" cy="12" r="2.2" fill={GOLD} />
    </Svg>
  ),
  footer: (
    <Svg viewBox="0 0 100 42" className="h-12 w-28">
      <path
        d="M26 28C12 16 2 24 10 34c6 6 14 0 16-6ZM74 28c14-12 24-4 16 6-6 6-14 0-16-6Z"
        fill={SAGE}
        opacity=".9"
      />
      <circle cx="36" cy="24" r="11" fill={PEACH} />
      <circle cx="64" cy="24" r="11" fill={PEACH} />
      <circle cx="50" cy="19" r="14" fill={CREAM} />
      <circle cx="50" cy="19" r="7" fill={ROSE} opacity=".7" />
      <circle cx="50" cy="19" r="2.8" fill={GOLD} />
    </Svg>
  ),
};

export default art;
