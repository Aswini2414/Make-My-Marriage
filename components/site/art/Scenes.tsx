import type { Theme } from "@/modules/weddings/schema";
import { BanyanScene } from "./BanyanScene";
import { Dove } from "./Symbols";

// The hero art when a wedding has no cover photo yet: one small illustration per theme (never
// sample text). Inline SVG in the theme's colours, decorative.

const svgProps = {
  "aria-hidden": true,
  fill: "none",
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

function GopuramScene({ className }: { className?: string }) {
  return (
    <svg
      {...svgProps}
      viewBox="0 0 280 210"
      className={className}
      stroke="var(--site-accent)"
      strokeWidth="1.6"
    >
      <circle cx="140" cy="120" r="70" fill="var(--site-accent)" fillOpacity="0.12" stroke="none" />
      <path d="M140 14v10M132 24h16" />
      <path d="M118 34h44l-4 14h-36Z" fill="var(--site-secondary)" fillOpacity="0.3" />
      <path d="M104 48h72l-5 18h-62Z" fill="var(--site-secondary)" fillOpacity="0.3" />
      <path d="M90 66h100l-6 24h-88Z" fill="var(--site-secondary)" fillOpacity="0.3" />
      <path d="M76 90h128v82H76Z" fill="var(--site-secondary)" fillOpacity="0.2" />
      <path d="M124 172v-36a16 16 0 0 1 32 0v36" fill="var(--site-page)" />
      <path d="M40 172h200M56 182h168" />
      <g fill="var(--site-accent)" stroke="none">
        <circle cx="96" cy="108" r="3" />
        <circle cx="184" cy="108" r="3" />
        <circle cx="96" cy="140" r="3" />
        <circle cx="184" cy="140" r="3" />
      </g>
      <path d="M30 196q110-8 220 0" strokeDasharray="2 5" />
    </svg>
  );
}

function PeacockScene({ className }: { className?: string }) {
  const feather = (a: number) => (
    <g transform={`rotate(${a} 140 150)`}>
      <path d="M140 150V50" stroke="var(--site-secondary)" strokeWidth="1.4" />
      <ellipse
        cx="140"
        cy="58"
        rx="12"
        ry="18"
        fill="var(--site-secondary)"
        fillOpacity="0.28"
        stroke="var(--site-secondary)"
      />
      <ellipse cx="140" cy="58" rx="7" ry="11" fill="var(--site-text)" />
      <ellipse cx="140" cy="58" rx="3" ry="5" fill="var(--site-accent)" />
    </g>
  );
  return (
    <svg {...svgProps} viewBox="0 0 280 210" className={className}>
      {[-60, -40, -20, 0, 20, 40, 60].map((a) => (
        <g key={a}>{feather(a)}</g>
      ))}
      <path d="M128 170c0-14 4-22 12-22s12 8 12 22Z" fill="var(--site-text)" />
      <circle cx="140" cy="142" r="7" fill="var(--site-text)" />
      <path d="M140 135v-8M137 127l3-6 3 6" stroke="var(--site-text)" strokeWidth="1.4" />
      <path d="M60 180q80-14 160 0" stroke="var(--site-accent)" strokeWidth="1.4" />
      <path
        d="M30 190c10-12 24-12 30 0M220 190c10-12 24-12 30 0"
        stroke="var(--site-accent-text)"
        strokeWidth="1.2"
      />
    </svg>
  );
}

function PushpaScene({ className }: { className?: string }) {
  const bloom = (x: number, y: number, r: number, c: string) => (
    <g transform={`translate(${x} ${y})`} fill={c} fillOpacity="0.6">
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <ellipse key={a} cy={-r * 0.7} rx={r * 0.42} ry={r * 0.7} transform={`rotate(${a})`} />
      ))}
      <circle r={r * 0.28} fill="var(--site-accent)" />
    </g>
  );
  return (
    <svg {...svgProps} viewBox="0 0 280 210" className={className}>
      <circle
        cx="140"
        cy="105"
        r="74"
        stroke="var(--site-text)"
        strokeOpacity="0.45"
        strokeWidth="1.4"
      />
      <g fill="var(--site-text)" fillOpacity="0.3">
        <path d="M60 80c4-14 18-20 28-14-4 12-14 18-28 14Z" />
        <path d="M200 142c-4 14-18 20-28 14 4-12 14-18 28-14Z" />
        <path d="M80 160c-10-8-12-20-6-28 10 4 14 16 6 28Z" />
        <path d="M204 70c10 8 12 20 6 28-10-4-14-16-6-28Z" />
      </g>
      {bloom(140, 34, 18, "var(--site-secondary)")}
      {bloom(66, 110, 16, "var(--site-accent)")}
      {bloom(214, 110, 16, "var(--site-accent)")}
      {bloom(140, 178, 18, "var(--site-secondary)")}
      {bloom(90, 52, 11, "var(--site-accent)")}
      {bloom(190, 160, 11, "var(--site-accent)")}
    </svg>
  );
}

function GraceScene({ className }: { className?: string }) {
  return (
    <div className={`relative mx-auto ${className ?? ""}`}>
      <svg
        {...svgProps}
        viewBox="0 0 280 210"
        className="w-full"
        stroke="var(--site-accent)"
        strokeWidth="1.6"
      >
        <path
          d="M80 200V90a60 60 0 0 1 120 0v110Z"
          fill="var(--site-secondary)"
          fillOpacity="0.14"
        />
        <path d="M92 200V92a48 48 0 0 1 96 0v108" strokeWidth="1" />
        <path d="M140 44v156M92 120h96" strokeWidth="1" />
        <path d="M60 200h160" />
        <g stroke="var(--site-secondary)" strokeWidth="1.3">
          <path d="M40 190C46 150 54 120 70 96" />
          <path d="M240 190C234 150 226 120 210 96" />
        </g>
        <g
          fill="var(--site-secondary)"
          fillOpacity="0.45"
          stroke="var(--site-secondary)"
          strokeWidth="1"
        >
          <path d="M50 150c-8-4-10-12-6-18 8 2 10 10 6 18Z" />
          <path d="M60 122c-8-4-10-12-6-18 8 2 10 10 6 18Z" />
          <path d="M230 150c8-4 10-12 6-18-8 2-10 10-6 18Z" />
          <path d="M220 122c8-4 10-12 6-18-8 2-10 10-6 18Z" />
        </g>
      </svg>
      <Dove className="absolute top-[18%] left-1/2 h-12 w-12 -translate-x-1/2 text-(--site-accent)" />
    </div>
  );
}

function LinenScene({ className }: { className?: string }) {
  return (
    <svg
      {...svgProps}
      viewBox="0 0 280 210"
      className={className}
      stroke="var(--site-accent)"
      strokeWidth="1.2"
    >
      <path d="M30 150Q140 110 250 70" />
      {[0, 1, 2, 3, 4].map((i) => (
        <path key={i} d={`M${60 + i * 36} ${140 - i * 16}c-6-14 2-22 10-18-2 10-6 16-10 18Z`} />
      ))}
      <path d="M140 60c-14 14-14 38 0 52 14-14 14-38 0-52Z" stroke="var(--site-text)" />
      <path d="M140 64v80" stroke="var(--site-text)" />
    </svg>
  );
}

/** The illustrated hero for a theme with no cover photo. */
export function NoCoverArt({ theme, className }: { theme: Theme; className?: string }) {
  switch (theme) {
    case "gopuram":
      return <GopuramScene className={className} />;
    case "mayuri":
      return <PeacockScene className={className} />;
    case "pushpa":
      return <PushpaScene className={className} />;
    case "grace":
      return <GraceScene className={className} />;
    case "linen":
      return <LinenScene className={className} />;
    case "studio":
    case "blush":
      return <BanyanScene line className={className} />;
    default:
      return <BanyanScene className={className} />;
  }
}
