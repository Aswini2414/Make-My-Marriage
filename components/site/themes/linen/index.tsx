import { Deco, Drift, petal, spreadDrift, Svg } from "../../art/kit";
import { NoCoverArt } from "../../art/Scenes";
import type { ThemeArt } from "../types";

// Linen: calm, on paper. A thin double-line frame with corner flourishes, a pressed leaf and a
// botanical sprig in two corners, a faint paper grain, one ring line motif, a terracotta footer.
// No religious symbol.

const LINE = "var(--site-deco-a)";
const DARK = "var(--site-deco-b)";
const SAND = "var(--site-deco-c)";

const flourish = (cls: string, flip: string) => (
  <Deco className={`${cls} size-12 md:size-16 ${flip}`}>
    <Svg viewBox="0 0 64 64" className="size-full">
      <path d="M4 60V8Q4 4 8 4h52" fill="none" stroke={LINE} strokeWidth="1.4" />
      <path d="M10 60V14Q10 10 14 10h46" fill="none" stroke={LINE} strokeWidth=".8" opacity=".7" />
      <path d="M14 20c6 0 10-4 10-10-6 0-10 4-10 10Z" fill="none" stroke={LINE} strokeWidth="1" />
    </Svg>
  </Deco>
);

const leaf = (
  <Svg viewBox="0 0 90 110" className="h-24 w-auto md:h-32">
    <path
      d="M45 8C14 30 10 70 45 104 80 70 76 30 45 8Z"
      fill={SAND}
      opacity=".55"
      stroke={LINE}
      strokeWidth="1.2"
    />
    <path
      d="M45 14v92M45 40 26 54M45 40l19 14M45 62 22 78M45 62l23 16"
      stroke={LINE}
      strokeWidth="1"
      fill="none"
    />
  </Svg>
);

const sprig = (
  <Svg viewBox="0 0 80 110" className="h-24 w-auto md:h-32">
    <path
      d="M40 106C40 70 46 36 62 6"
      fill="none"
      stroke={LINE}
      strokeWidth="1.4"
      strokeLinecap="round"
    />
    {[88, 70, 52, 34, 18].map((y, i) => (
      <g key={y}>
        <ellipse
          cx={30 + i * 3}
          cy={y}
          rx="9"
          ry="4.2"
          fill="none"
          stroke={DARK}
          strokeWidth="1"
          transform={`rotate(-30 ${30 + i * 3} ${y})`}
        />
        <ellipse
          cx={52 + i * 2}
          cy={y - 8}
          rx="9"
          ry="4.2"
          fill="none"
          stroke={DARK}
          strokeWidth="1"
          transform={`rotate(26 ${52 + i * 2} ${y - 8})`}
        />
      </g>
    ))}
  </Svg>
);

const bit = () => petal("#E2C5A8");

const art: ThemeArt = {
  backdrop: (
    // A faint paper grain: tiny specks on the band.
    <Deco className="inset-0 opacity-30">
      <Svg viewBox="0 0 40 40" preserve="none" className="size-full">
        <defs>
          <pattern id="l-grain" width="40" height="40" patternUnits="userSpaceOnUse">
            {[
              [5, 7],
              [19, 3],
              [31, 12],
              [12, 22],
              [27, 30],
              [4, 35],
              [36, 38],
            ].map(([x, y]) => (
              <circle key={`${x}${y}`} cx={x} cy={y} r=".7" fill="#9A5536" />
            ))}
          </pattern>
        </defs>
        <rect width="40" height="40" fill="url(#l-grain)" />
      </Svg>
    </Deco>
  ),
  drift: <Drift items={spreadDrift(4, bit, 14)} />,
  panelTop: (
    <Deco className="inset-x-0 top-0 flex h-16 items-start justify-center pt-4 md:h-24 md:pt-6">
      <Svg viewBox="0 0 200 30" className="h-6 w-48">
        <path d="M0 15h84M116 15h84" stroke={LINE} strokeWidth="1" />
        <circle cx="94" cy="15" r="6" fill="none" stroke={LINE} strokeWidth="1.4" />
        <circle cx="106" cy="15" r="6" fill="none" stroke={DARK} strokeWidth="1.4" />
      </Svg>
    </Deco>
  ),
  corners: (
    <>
      {flourish("top-2 left-2", "")}
      {flourish("top-2 right-2", "-scale-x-100")}
      {flourish("bottom-2 left-2", "-scale-y-100")}
      {flourish("right-2 bottom-2", "rotate-180")}
    </>
  ),
  sides: (
    <>
      <Deco hideOnPhone className="bottom-8 left-6">
        {leaf}
      </Deco>
      <Deco hideOnPhone className="right-6 bottom-8">
        {sprig}
      </Deco>
    </>
  ),
  noCover: <NoCoverArt theme="linen" className="w-full" />,
  divider: (
    <Svg viewBox="0 0 240 20" className="h-5 w-[min(260px,70vw)]">
      <path d="M0 10h100M140 10h100" stroke={LINE} strokeWidth="1" />
      <circle cx="114" cy="10" r="5" fill="none" stroke={LINE} strokeWidth="1.2" />
      <circle cx="126" cy="10" r="5" fill="none" stroke={DARK} strokeWidth="1.2" />
    </Svg>
  ),
  footer: (
    <Svg viewBox="0 0 240 20" className="h-5 w-[min(260px,70vw)]">
      <path d="M0 10h100M140 10h100" stroke="#F0D9C4" strokeWidth="1" />
      <circle cx="114" cy="10" r="5" fill="none" stroke="#F0D9C4" strokeWidth="1.2" />
      <circle cx="126" cy="10" r="5" fill="none" stroke="#F0D9C4" strokeWidth="1.2" />
    </Svg>
  ),
};

export default art;
