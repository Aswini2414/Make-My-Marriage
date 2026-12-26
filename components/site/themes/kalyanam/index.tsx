import { Deco, Drift, petal, spreadDrift, Svg } from "../../art/kit";
import { LotusDivider } from "../../art/Ornaments";
import { NoCoverArt } from "../../art/Scenes";
import type { ThemeArt } from "../types";

// Kalyanam: a temple wedding in kumkum red and turmeric gold. A mango-leaf and marigold toran with
// bells across the top, a temple-stripe band, a nadaswaram and a thavil beside the names, brass
// lamps, marigold garlands down the sides, a rangoli behind the hero and falling marigold petals.

const GREEN = "var(--site-secondary)";
const RED = "var(--site-deco-a)";
const GOLD = "var(--site-deco-b)";
const BRIGHT = "var(--site-deco-c)";

/** A repeating temple border: small gold and red steps. */
function TempleStripe({ className = "" }: { className?: string }) {
  return (
    <Svg viewBox="0 0 2000 14" preserve="none" className={className}>
      <defs>
        <pattern id="k-stripe" width="28" height="14" patternUnits="userSpaceOnUse">
          <rect width="28" height="14" fill={RED} />
          <path d="M0 14 7 3l7 11 7-11 7 11Z" fill={BRIGHT} />
          <rect y="0" width="28" height="2" fill={GOLD} />
        </pattern>
      </defs>
      <rect width="2000" height="14" fill="url(#k-stripe)" />
    </Svg>
  );
}

/** The toran: mango leaves hanging in a row with a marigold above each pair and a bell between. */
function Toran() {
  return (
    <Svg viewBox="0 0 2000 90" preserve="xMidYMin slice" className="size-full">
      <defs>
        <pattern id="k-toran" width="64" height="90" patternUnits="userSpaceOnUse">
          <path d="M0 8Q32 22 64 8" fill="none" stroke={GREEN} strokeWidth="2" />
          <path d="M14 14C6 30 8 48 14 58 20 48 22 30 14 14Z" fill={GREEN} />
          <path d="M50 14C42 30 44 48 50 58 56 48 58 30 50 14Z" fill={GREEN} />
          <path d="M14 18V54M50 18V54" stroke="var(--site-card-bg)" strokeWidth=".8" opacity=".5" />
          <circle cx="32" cy="14" r="7" fill={BRIGHT} />
          <circle cx="32" cy="14" r="3.4" fill={RED} />
          <path d="M32 21v14" stroke={GOLD} strokeWidth="1.4" />
          <path d="M26 46c0-8 12-8 12 0v6H26Z" fill={GOLD} stroke={RED} strokeWidth="1" />
          <circle cx="32" cy="55" r="2.2" fill={RED} />
        </pattern>
      </defs>
      <rect width="2000" height="90" fill="url(#k-toran)" />
    </Svg>
  );
}

/** A strand of marigolds, hanging down. */
function MarigoldStrand() {
  return (
    <Svg viewBox="0 0 32 600" preserve="xMidYMin slice" className="size-full">
      <defs>
        <pattern id="k-strand" width="32" height="38" patternUnits="userSpaceOnUse">
          <path d="M16 0v38" stroke={GREEN} strokeWidth="1.4" />
          <circle cx="16" cy="19" r="9" fill={GOLD} />
          <circle cx="16" cy="19" r="6" fill={BRIGHT} />
          <circle cx="16" cy="19" r="2.6" fill={RED} />
        </pattern>
      </defs>
      <rect width="32" height="600" fill="url(#k-strand)" />
    </Svg>
  );
}

/** A nadaswaram: the long reed pipe, flaring to a bell. */
const Nadaswaram = (
  <Svg viewBox="0 0 70 150" className="h-36 w-auto">
    <path d="M30 6h10l2 100H28Z" fill={GOLD} stroke={RED} strokeWidth="1.5" />
    <path d="M24 106h22l12 40H12Z" fill={RED} stroke={GOLD} strokeWidth="1.5" />
    <path d="M26 122h18M22 134h26" stroke={BRIGHT} strokeWidth="1.6" />
    {[24, 40, 56, 72, 88].map((y) => (
      <circle key={y} cx="35" cy={y} r="2.4" fill={RED} />
    ))}
    <rect x="30" y="2" width="10" height="8" rx="3" fill={RED} />
  </Svg>
);

/** A thavil: a barrel drum with its lacing and two sticks. */
const Thavil = (
  <Svg viewBox="0 0 110 130" className="h-32 w-auto">
    <path d="M18 34c-8 30-8 56 0 80h74c8-24 8-50 0-80Z" fill={RED} stroke={GOLD} strokeWidth="2" />
    <ellipse cx="55" cy="34" rx="37" ry="11" fill={BRIGHT} stroke={GOLD} strokeWidth="2" />
    <ellipse cx="55" cy="114" rx="37" ry="11" fill={GOLD} stroke={RED} strokeWidth="2" />
    <path
      d="M30 40 44 108M55 44v68M80 40 66 108M22 52 36 104M88 52 74 104"
      stroke={BRIGHT}
      strokeWidth="1.5"
    />
    <path d="M96 6l-26 24M108 14 84 34" stroke={GOLD} strokeWidth="3.4" strokeLinecap="round" />
  </Svg>
);

/** A brass kuthuvilakku: a tall lamp with a lit flame. */
const Lamp = (
  <Svg viewBox="0 0 44 90" className="h-20 w-auto">
    <circle cx="22" cy="12" r="12" fill={BRIGHT} opacity=".45" />
    <path d="M22 2c4 6 5 10 0 14-5-4-4-8 0-14Z" fill="#E8A33D" />
    <path d="M10 22h24l-4 8H14Z" fill={GOLD} stroke={RED} strokeWidth="1" />
    <path d="M20 30h4v26h-4Z" fill={GOLD} />
    <path d="M12 56c2-6 18-6 20 0l4 12H8Z" fill={GOLD} stroke={RED} strokeWidth="1" />
    <path d="M6 68h32l2 16H4Z" fill={RED} stroke={GOLD} strokeWidth="1" />
  </Svg>
);

/** A rangoli: nested petals in rings, drawn faintly behind the hero. */
const Rangoli = (
  <Svg viewBox="0 0 400 400" className="size-[min(120vw,900px)]">
    {[170, 128, 88, 52].map((r, i) => (
      <g key={r}>
        <circle
          cx="200"
          cy="200"
          r={r}
          fill="none"
          stroke={BRIGHT}
          strokeWidth="2"
          strokeDasharray={i % 2 ? "3 6" : undefined}
        />
        {Array.from({ length: 12 + i * 4 }, (_, k) => {
          const a = (k / (12 + i * 4)) * Math.PI * 2;
          return (
            <ellipse
              key={k}
              cx={200 + Math.cos(a) * r}
              cy={200 + Math.sin(a) * r}
              rx="9"
              ry="4.4"
              fill="none"
              stroke={BRIGHT}
              strokeWidth="1.4"
              transform={`rotate(${(a * 180) / Math.PI} ${200 + Math.cos(a) * r} ${200 + Math.sin(a) * r})`}
            />
          );
        })}
      </g>
    ))}
  </Svg>
);

const marigold = (i: number) => petal(i % 2 ? "var(--site-deco-c)" : "var(--site-deco-b)");

const art: ThemeArt = {
  backdrop: (
    <>
      <Deco className="inset-x-0 top-0 h-3">
        <TempleStripe className="size-full" />
      </Deco>
      <Deco className="inset-x-0 bottom-0 h-3">
        <TempleStripe className="size-full" />
      </Deco>
      <Deco className="inset-0 flex items-center justify-center opacity-[0.16]">{Rangoli}</Deco>
    </>
  ),
  sides: (
    <>
      <Deco hideOnPhone className="top-24 bottom-24 left-3 w-8">
        <MarigoldStrand />
      </Deco>
      <Deco hideOnPhone className="top-24 right-3 bottom-24 w-8">
        <MarigoldStrand />
      </Deco>
    </>
  ),
  drift: <Drift items={spreadDrift(8, marigold, 16)} />,
  panelTop: (
    <Deco className="inset-x-0 top-0 h-16 overflow-hidden rounded-t-xl md:h-24">
      <Toran />
    </Deco>
  ),
  flank: { left: Nadaswaram, right: Thavil },
  panelBottom: (
    <>
      <Deco hideOnPhone className="bottom-4 left-5">
        {Lamp}
      </Deco>
      <Deco hideOnPhone className="right-5 bottom-4">
        {Lamp}
      </Deco>
    </>
  ),
  noCover: <NoCoverArt theme="kalyanam" className="w-full" />,
  divider: <LotusDivider />,
  footer: (
    <Svg viewBox="0 0 360 28" className="h-7 w-72">
      <path d="M0 14h150M210 14h150" stroke={BRIGHT} strokeWidth="1.2" />
      <circle cx="180" cy="14" r="9" fill={BRIGHT} />
      <circle cx="180" cy="14" r="4" fill={RED} />
      {[140, 160, 200, 220].map((x) => (
        <circle key={x} cx={x} cy="14" r="3.4" fill={GOLD} />
      ))}
    </Svg>
  ),
};

export default art;
