import { Deco, Drift, petal, spreadDrift, Svg } from "../../art/kit";
import { NoCoverArt } from "../../art/Scenes";
import type { ThemeArt } from "../types";

// Jasmine: a garden of mallipoo. A double swag of jasmine across the top, strands down the sides,
// clusters at the panel's corners and around the photo in Fill, leaf pattern behind, brass diyas
// and a kalash in the footer, drifting buds and gold sparkles.

const FOREST = "var(--site-deco-a)";
const DEEP = "var(--site-deco-b)";
const GOLD = "var(--site-deco-c)";
const WHITE = "#FFFFFF";

/** The shared drawings, defined once for the page and reused with <use>. */
const defs = (
  <>
    <g id="j-cluster">
      <path d="M-12 5c5-7 11-8 15-3-5 6-10 7-15 3Z" fill={FOREST} opacity=".9" />
      <path d="M12 5c-5-7-11-8-15-3 5 6 10 7 15 3Z" fill={DEEP} opacity=".85" />
      <ellipse
        cx="-7"
        cy="-2"
        rx="4.2"
        ry="6.8"
        fill={WHITE}
        stroke={FOREST}
        strokeWidth=".9"
        transform="rotate(-28 -7 -2)"
      />
      <ellipse
        cx="7"
        cy="-2"
        rx="4.2"
        ry="6.8"
        fill={WHITE}
        stroke={FOREST}
        strokeWidth=".9"
        transform="rotate(28 7 -2)"
      />
      <ellipse cx="0" cy="-6" rx="4.5" ry="7.4" fill={WHITE} stroke={DEEP} strokeWidth=".95" />
      <circle cx="0" cy="4.5" r="2.6" fill={GOLD} />
    </g>
    <g id="j-bud">
      <path d="M0 0c2-4 6-6 9-4-1 4-5 6-9 4Z" fill={FOREST} />
      <ellipse cy="-6" rx="3.5" ry="6" fill={WHITE} stroke={FOREST} strokeWidth=".9" />
    </g>
    <g id="j-diya">
      <circle cx="20" cy="14" r="12" fill="#FDE68A" opacity=".55" />
      <path d="M20 5c3 6 4 10 0 13-4-3-3-7 0-13Z" fill="#E6A832" />
      <path d="M7 20q13 8 26 0l-3 6q-10 5-20 0Z" fill={GOLD} stroke="#8C6D2E" strokeWidth=".8" />
      <path d="M15 28h10l2 4H13Z" fill="#B58E43" stroke="#8C6D2E" strokeWidth=".8" />
    </g>
    <g id="j-kalash">
      <path d="M16 18C10 10 6 12 10 20ZM24 18c6-8 10-6 6 2ZM20 16c-3-9 3-9 0 0Z" fill={DEEP} />
      <circle cx="20" cy="17" r="5.5" fill="#8C6239" stroke="#5C3D1E" strokeWidth=".8" />
      <path d="M13 21q7 2 14 0l2 8q0 7-9 7t-9-7Z" fill={GOLD} stroke="#8C6D2E" strokeWidth=".9" />
      <rect x="14" y="36" width="12" height="2.5" rx="1" fill="#B58E43" />
    </g>
  </>
);

const ref = (id: string, x: number, y: number, s = 1, r = 0) => (
  <use
    key={`${id}${x}${y}`}
    href={`#${id}`}
    transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}
  />
);

/** A swag that repeats across any width: a scallop of thread with a cluster at its low point. */
function Swag({ rows = 2 }: { rows?: 1 | 2 }) {
  return (
    <Svg viewBox="0 0 2000 100" preserve="xMidYMin slice" className="size-full">
      <defs>
        <pattern id="j-swag" width="130" height="100" patternUnits="userSpaceOnUse">
          <path d="M0 6Q65 80 130 6" fill="none" stroke={FOREST} strokeWidth="1.8" />
          {rows === 2 && (
            <path
              d="M0 18Q65 92 130 18"
              fill="none"
              stroke={DEEP}
              strokeWidth="1.3"
              opacity=".65"
            />
          )}
          {ref("j-cluster", 65, 54, 1.25)}
          {ref("j-cluster", 24, 28, 0.95, -25)}
          {ref("j-cluster", 106, 28, 0.95, 25)}
        </pattern>
      </defs>
      <rect width="2000" height="100" fill="url(#j-swag)" />
    </Svg>
  );
}

function SideStrand() {
  return (
    <Svg viewBox="0 0 56 600" preserve="xMidYMin slice" className="size-full">
      <defs>
        <pattern id="j-strand" width="56" height="110" patternUnits="userSpaceOnUse">
          <path d="M28 0v110" stroke={FOREST} strokeWidth="1.4" />
          {ref("j-cluster", 28, 55, 1.2)}
          {ref("j-bud", 28, 100, 1, 90)}
        </pattern>
      </defs>
      <rect width="56" height="600" fill="url(#j-strand)" />
    </Svg>
  );
}

const corner = (cls: string, flip: string) => (
  <Deco hideOnPhone className={`${cls} size-20 ${flip}`}>
    <Svg viewBox="0 0 64 64" className="size-full">
      {ref("j-cluster", 26, 26, 1.4, -35)}
      {ref("j-bud", 46, 14, 1.2, 40)}
      {ref("j-bud", 12, 46, 1.2, -50)}
    </Svg>
  </Deco>
);

const sprig = (
  <Svg viewBox="0 0 56 56" className="size-full">
    <path
      d="M4 52C14 34 28 20 50 10"
      fill="none"
      stroke={FOREST}
      strokeWidth="1.4"
      strokeLinecap="round"
    />
    <path
      d="M16 36c-7-2-10-8-7-12 6 1 9 6 7 12ZM30 24c2-7 8-10 12-7-1 6-6 9-12 7Z"
      fill={FOREST}
      opacity=".85"
    />
    <ellipse
      cx="20"
      cy="30"
      rx="4"
      ry="6.8"
      fill={WHITE}
      stroke={FOREST}
      strokeWidth=".9"
      transform="rotate(-35 20 30)"
    />
    <ellipse
      cx="32"
      cy="18"
      rx="3.8"
      ry="6.2"
      fill={WHITE}
      stroke={FOREST}
      strokeWidth=".9"
      transform="rotate(-55 32 18)"
    />
    <circle cx="26" cy="24" r="2.4" fill={GOLD} />
  </Svg>
);

const bud = (i: number) => (
  <svg viewBox="-6 -14 22 22" className="size-full">
    <use href="#j-bud" transform={`rotate(${i * 30})`} />
  </svg>
);
const bit = (i: number) => (i % 2 ? petal(WHITE, FOREST) : bud(i));

const art: ThemeArt = {
  defs,
  backdrop: (
    <>
      <Deco className="inset-0 opacity-[0.12]">
        <Svg viewBox="0 0 80 80" preserve="none" className="size-full">
          <defs>
            <pattern id="j-leaves" width="80" height="80" patternUnits="userSpaceOnUse">
              <path
                d="M16 12c5 0 9 4 9 9-5 0-9-4-9-9ZM58 50c5 0 9 4 9 9-5 0-9-4-9-9ZM56 18c0-5 4-9 9-9 0 5-4 9-9 9Z"
                fill="#FFFFFF"
              />
              <circle cx="40" cy="40" r="2.2" fill="#FFFFFF" />
            </pattern>
          </defs>
          <rect width="80" height="80" fill="url(#j-leaves)" />
        </Svg>
      </Deco>
    </>
  ),
  sides: (
    <>
      <Deco hideOnPhone className="top-10 bottom-10 left-4 w-12">
        <SideStrand />
      </Deco>
      <Deco hideOnPhone className="top-10 right-4 bottom-10 w-12">
        <SideStrand />
      </Deco>
    </>
  ),
  drift: <Drift items={spreadDrift(8, bit, 18)} />,
  panelTop: (
    <Deco className="inset-x-0 top-0 h-16 overflow-hidden rounded-t-xl md:h-24">
      <Swag />
    </Deco>
  ),
  corners: (
    <>
      {corner("-top-5 -left-5", "")}
      {corner("-top-5 -right-5", "-scale-x-100")}
      {corner("-bottom-5 -left-5", "-scale-y-100")}
      {corner("-right-5 -bottom-5", "rotate-180")}
    </>
  ),
  fillFrame: (
    <>
      <Deco className="-top-3 -left-3 size-12 md:-top-5 md:-left-5 md:size-16">
        <Svg viewBox="0 0 64 64" className="size-full">
          {ref("j-cluster", 26, 26, 1.5, -35)}
        </Svg>
      </Deco>
      <Deco className="-top-3 -right-3 size-12 md:-top-5 md:-right-5 md:size-16">
        <Svg viewBox="0 0 64 64" className="size-full">
          {ref("j-cluster", 38, 26, 1.5, 35)}
        </Svg>
      </Deco>
    </>
  ),
  noCover: <NoCoverArt theme="jasmine" className="w-full" />,
  divider: (
    <Svg viewBox="0 0 360 32" className="h-8 w-[min(380px,80vw)]">
      <path d="M0 16Q60 28 120 16T240 16T360 16" fill="none" stroke={FOREST} strokeWidth="1.3" />
      {[30, 90, 150, 210, 270, 330].map((x) => ref("j-cluster", x, 18, 0.9))}
      <circle cx="180" cy="10" r="3.6" fill={GOLD} />
    </Svg>
  ),
  card: sprig,
  footer: (
    <div className="flex flex-col items-center gap-3">
      <Svg viewBox="0 0 160 40" className="h-10 w-40">
        {ref("j-diya", 0, 4, 0.9)}
        {ref("j-kalash", 60, 0, 0.95)}
        {ref("j-diya", 116, 4, 0.9)}
      </Svg>
      <Svg viewBox="0 0 360 32" className="h-8 w-[min(420px,86vw)]">
        <path
          d="M0 16Q60 28 120 16T240 16T360 16"
          fill="none"
          stroke="#FBFBF8"
          strokeWidth="1.2"
          opacity=".7"
        />
        {[30, 90, 150, 210, 270, 330].map((x) => ref("j-cluster", x, 18, 0.9))}
      </Svg>
    </div>
  ),
};

export default art;
