import { Deco, Drift, petal, spreadDrift, Strip, Svg } from "../../art/kit";
import { NoCoverArt } from "../../art/Scenes";
import type { ThemeArt } from "../types";

// Pushpa: a watercolour flower garland. A garland of marigold, rose and leaves across the top, a
// floral frame around the photo in Fill, butterflies and bees, drifting petals, a flower garland in
// the footer.

const LEAF = "var(--site-deco-a)";
const ROSE = "var(--site-deco-b)";
const MARIGOLD = "var(--site-deco-c)";

const blossom = (x: number, y: number, r: number, fill: string, heart: string) => (
  <g key={`${x}${y}`}>
    <circle cx={x} cy={y} r={r} fill={fill} opacity=".92" />
    <circle cx={x} cy={y} r={r * 0.55} fill={heart} opacity=".75" />
  </g>
);

const garlandTile = (
  <>
    <path d="M0 14Q50 40 100 14" fill="none" stroke={LEAF} strokeWidth="2" />
    <path
      d="M18 26c-10 0-16-8-12-14 8 0 14 6 12 14ZM82 26c10 0 16-8 12-14-8 0-14 6-12 14Z"
      fill={LEAF}
      opacity=".85"
    />
    {blossom(50, 34, 13, MARIGOLD, "#B6790A")}
    {blossom(22, 22, 8, ROSE, "#9E3B52")}
    {blossom(78, 22, 8, ROSE, "#9E3B52")}
    <circle cx="50" cy="34" r="3" fill="#FFF1D0" />
  </>
);

const butterfly = (c: string) => (
  <svg viewBox="0 0 24 24" className="size-full">
    <path
      d="M12 12C6 2 1 6 3 12c1 4 6 4 9 0ZM12 12c6-10 11-6 9 0-1 4-6 4-9 0Z"
      fill={c}
      opacity=".9"
    />
    <path d="M12 6v12" stroke="#2F4A36" strokeWidth="1.2" />
  </svg>
);

const bit = (i: number) =>
  i < 5 ? petal(i % 2 ? "#F7C5CE" : "#F2B65A") : butterfly(i % 2 ? "#D97A8B" : "#E8A33D");

const art: ThemeArt = {
  drift: <Drift items={spreadDrift(8, bit, 18)} />,
  panelTop: (
    <Deco className="inset-x-0 top-0 h-16 overflow-hidden rounded-t-xl md:h-24">
      <Strip id="p-garland" w={100} h={70} className="size-full">
        {garlandTile}
      </Strip>
    </Deco>
  ),
  corners: (
    <>
      <Deco hideOnPhone className="-top-5 -left-5 size-24">
        <Svg viewBox="0 0 80 80" className="size-full">
          <path d="M4 60C16 30 40 14 76 6" fill="none" stroke={LEAF} strokeWidth="2" />
          {blossom(22, 46, 14, MARIGOLD, "#B6790A")}
          {blossom(44, 26, 11, ROSE, "#9E3B52")}
          {blossom(62, 12, 7, MARIGOLD, "#B6790A")}
        </Svg>
      </Deco>
      <Deco hideOnPhone className="-top-5 -right-5 size-24 -scale-x-100">
        <Svg viewBox="0 0 80 80" className="size-full">
          <path d="M4 60C16 30 40 14 76 6" fill="none" stroke={LEAF} strokeWidth="2" />
          {blossom(22, 46, 14, ROSE, "#9E3B52")}
          {blossom(44, 26, 11, MARIGOLD, "#B6790A")}
          {blossom(62, 12, 7, ROSE, "#9E3B52")}
        </Svg>
      </Deco>
    </>
  ),
  fillFrame: (
    <>
      <Deco className="-top-3 -left-3 size-12 md:size-16">
        <Svg viewBox="0 0 40 40" className="size-full">
          {blossom(16, 16, 12, MARIGOLD, "#B6790A")}
          {blossom(30, 8, 6, ROSE, "#9E3B52")}
        </Svg>
      </Deco>
      <Deco className="-top-3 -right-3 size-12 md:size-16">
        <Svg viewBox="0 0 40 40" className="size-full">
          {blossom(24, 16, 12, ROSE, "#9E3B52")}
          {blossom(10, 8, 6, MARIGOLD, "#B6790A")}
        </Svg>
      </Deco>
    </>
  ),
  noCover: <NoCoverArt theme="pushpa" className="w-full" />,
  divider: (
    <Svg viewBox="0 0 200 40" className="h-10 w-[min(260px,70vw)]">
      <path d="M0 20Q50 6 100 20T200 20" fill="none" stroke={LEAF} strokeWidth="1.6" />
      {blossom(60, 16, 7, ROSE, "#9E3B52")}
      {blossom(100, 22, 9, MARIGOLD, "#B6790A")}
      {blossom(140, 16, 7, ROSE, "#9E3B52")}
    </Svg>
  ),
  card: (
    <Svg viewBox="0 0 56 56" className="size-full">
      <path d="M56 14C40 16 28 24 22 36" fill="none" stroke={LEAF} strokeWidth="1.6" />
      {blossom(44, 14, 9, ROSE, "#9E3B52")}
      {blossom(30, 28, 6, MARIGOLD, "#B6790A")}
    </Svg>
  ),
  footer: (
    <Svg viewBox="0 0 360 36" className="h-9 w-[min(420px,86vw)]">
      <path
        d="M0 18Q45 4 90 18T180 18T270 18T360 18"
        fill="none"
        stroke="#FFFBF3"
        strokeWidth="1.4"
        opacity=".7"
      />
      {[30, 90, 150, 210, 270, 330].map((x, i) =>
        blossom(x, 20, 7, i % 2 ? ROSE : MARIGOLD, i % 2 ? "#9E3B52" : "#B6790A"),
      )}
    </Svg>
  ),
};

export default art;
