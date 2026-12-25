import { OliveBranch } from "./Ornaments";

// Borders, crowns and dividers for the newer themes: our own inline SVG, decorative, coloured from
// the theme's CSS variables. Patterns repeat a small tile, so a stretch of any width costs a few
// hundred bytes.

type StripProps = { className?: string };

function Strip({
  id,
  width,
  height,
  children,
  className = "",
}: {
  id: string;
  width: number;
  height: number;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <svg aria-hidden="true" width="100%" height={height} className={`block ${className}`}>
      <defs>
        <pattern id={id} width={width} height={height} patternUnits="userSpaceOnUse">
          {children}
        </pattern>
      </defs>
      <rect width="100%" height={height} fill={`url(#${id})`} />
    </svg>
  );
}

/** A row of kolam: dots joined by looping diamonds, in antique gold. */
export function KolamBorder({ className }: StripProps) {
  return (
    <Strip id="kolam" width={48} height={32} className={className}>
      <g fill="none" stroke="var(--site-accent)" strokeWidth="1.2">
        <path d="M24 4c10 6 14 8 14 12s-4 6-14 12C14 22 10 20 10 16s4-6 14-12Z" />
        <path d="M24 10c5 3 7 4 7 6s-2 3-7 6c-5-3-7-4-7-6s2-3 7-6Z" />
      </g>
      <g fill="var(--site-accent)">
        <circle cx="3" cy="16" r="1.6" />
        <circle cx="45" cy="16" r="1.6" />
        <circle cx="24" cy="16" r="1.4" />
      </g>
    </Strip>
  );
}

/** A small temple gateway (gopuram): stepped tiers under a row of finials. */
export function GopuramCrown({ className }: StripProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 64"
      width="120"
      height="64"
      fill="none"
      stroke="var(--site-accent)"
      strokeWidth="1.4"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M60 4v6M56 10h8" />
      <path d="M44 16h32l-3 8H47Z" fill="var(--site-accent)" fillOpacity="0.15" />
      <path d="M36 24h48l-4 10H40Z" fill="var(--site-accent)" fillOpacity="0.15" />
      <path d="M28 34h64l-4 12H32Z" fill="var(--site-accent)" fillOpacity="0.15" />
      <path d="M20 46h80v12H20Z" fill="var(--site-accent)" fillOpacity="0.15" />
      <path d="M54 58V50a6 6 0 0 1 12 0v8" />
      <path d="M12 58h96" />
      <g fill="var(--site-accent)">
        <circle cx="48" cy="20" r="1.2" />
        <circle cx="72" cy="20" r="1.2" />
        <circle cx="42" cy="29" r="1.2" />
        <circle cx="78" cy="29" r="1.2" />
      </g>
    </svg>
  );
}

/** A brass diya between two rules. */
export function DiyaDivider({ className }: StripProps) {
  return (
    <div
      aria-hidden="true"
      className={`flex items-center justify-center gap-4 px-8 ${className ?? ""}`}
    >
      <span className="h-px w-16 bg-(--site-accent)/50 sm:w-32" />
      <svg
        width="36"
        height="30"
        viewBox="0 0 36 30"
        fill="none"
        stroke="var(--site-accent)"
        strokeWidth="1.3"
      >
        <path d="M18 2c-3 4-3 7 0 9 3-2 3-5 0-9Z" fill="var(--site-accent)" fillOpacity="0.3" />
        <path d="M4 16h28c0 7-6 12-14 12S4 23 4 16Z" fill="var(--site-accent)" fillOpacity="0.15" />
        <path d="M8 16c3-3 7-4 10-4s7 1 10 4" />
      </svg>
      <span className="h-px w-16 bg-(--site-accent)/50 sm:w-32" />
    </div>
  );
}

/** Peacock feathers (eye, teal and emerald) alternating with paisleys, in gold and magenta. */
export function PeacockBorder({ className }: StripProps) {
  return (
    <Strip id="peacock" width={96} height={48} className={className}>
      <g strokeWidth="1">
        <path d="M24 46C22 34 22 22 24 10" fill="none" stroke="var(--site-secondary)" />
        <ellipse
          cx="24"
          cy="14"
          rx="9"
          ry="12"
          fill="var(--site-secondary)"
          fillOpacity="0.25"
          stroke="var(--site-secondary)"
        />
        <ellipse cx="24" cy="14" rx="5" ry="7" fill="var(--site-text)" fillOpacity="0.85" />
        <ellipse cx="24" cy="14" rx="2" ry="3" fill="var(--site-accent)" />
      </g>
      <g
        fill="var(--site-accent-text)"
        fillOpacity="0.2"
        stroke="var(--site-accent-text)"
        strokeWidth="1"
      >
        <path d="M70 8c10 0 14 10 8 20-4 7-14 10-14 18 0-10-10-12-10-22 0-10 6-16 16-16Z" />
        <circle cx="70" cy="20" r="2.2" fill="var(--site-accent)" />
      </g>
    </Strip>
  );
}

/** A line with a diamond and beads, in the jewel colours. */
export function JewelDivider({ className }: StripProps) {
  return (
    <div
      aria-hidden="true"
      className={`flex items-center justify-center gap-3 px-8 ${className ?? ""}`}
    >
      <span className="h-px w-14 bg-(--site-accent)/60 sm:w-28" />
      <svg width="64" height="20" viewBox="0 0 64 20" strokeWidth="1.2">
        <circle cx="8" cy="10" r="2.5" fill="var(--site-secondary)" />
        <circle cx="20" cy="10" r="2.5" fill="var(--site-text)" />
        <path
          d="M32 1l8 9-8 9-8-9Z"
          fill="var(--site-accent-text)"
          fillOpacity="0.85"
          stroke="var(--site-accent)"
        />
        <circle cx="44" cy="10" r="2.5" fill="var(--site-text)" />
        <circle cx="56" cy="10" r="2.5" fill="var(--site-secondary)" />
      </svg>
      <span className="h-px w-14 bg-(--site-accent)/60 sm:w-28" />
    </div>
  );
}

function Bloom({ x, y, r, colour }: { x: number; y: number; r: number; colour: string }) {
  return (
    <g transform={`translate(${x} ${y})`} fill={colour} fillOpacity="0.55">
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse
          key={a}
          cx="0"
          cy={-r * 0.7}
          rx={r * 0.5}
          ry={r * 0.75}
          transform={`rotate(${a})`}
        />
      ))}
      <circle r={r * 0.3} fill="var(--site-accent)" fillOpacity="0.9" />
    </g>
  );
}

/** A soft watercolour-style garland of blooms and leaves (flat, translucent shapes). */
export function WatercolourGarland({ className }: StripProps) {
  return (
    <Strip id="watercolour" width={200} height={56} className={className}>
      <path
        d="M0 22Q50 46 100 22T200 22"
        fill="none"
        stroke="var(--site-text)"
        strokeOpacity="0.5"
      />
      <g fill="var(--site-text)" fillOpacity="0.28">
        <path d="M30 30c4 10 14 14 22 10-4-8-12-12-22-10Z" />
        <path d="M120 14c-4-8-12-10-18-6 4 8 10 10 18 6Z" />
        <path d="M170 34c4 8 12 12 18 8-4-8-10-10-18-8Z" />
      </g>
      <Bloom x={20} y={26} r={11} colour="var(--site-secondary)" />
      <Bloom x={72} y={34} r={9} colour="var(--site-accent)" />
      <Bloom x={100} y={24} r={12} colour="var(--site-secondary)" />
      <Bloom x={150} y={26} r={9} colour="var(--site-accent)" />
      <Bloom x={186} y={28} r={10} colour="var(--site-secondary)" />
    </Strip>
  );
}

/** A thin olive-branch line across the top (Grace). */
export function OliveBorder({ className }: StripProps) {
  return (
    <Strip id="olive-border" width={80} height={28} className={className}>
      <path d="M0 14h80" stroke="var(--site-secondary)" strokeOpacity="0.6" fill="none" />
      <g
        fill="var(--site-secondary)"
        fillOpacity="0.5"
        stroke="var(--site-secondary)"
        strokeWidth="0.8"
      >
        <path d="M20 14c-4-8 0-12 5-10-1 5-3 8-5 10Z" />
        <path d="M44 14c4 8 0 12-5 10 1-5 3-8 5-10Z" />
        <path d="M66 14c-4-8 0-12 5-10-1 5-3 8-5 10Z" />
      </g>
    </Strip>
  );
}

export function OliveDivider({ className }: StripProps) {
  return (
    <div
      aria-hidden="true"
      className={`flex items-center justify-center gap-4 px-8 ${className ?? ""}`}
    >
      <span className="h-px w-16 bg-(--site-accent)/50 sm:w-32" />
      <OliveBranch className="h-6 w-12" />
      <span className="h-px w-16 bg-(--site-accent)/50 sm:w-32" />
    </div>
  );
}
