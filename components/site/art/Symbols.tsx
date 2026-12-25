import type { Symbol_ } from "@/modules/website/symbols";

// The small symbols above the names: our own inline SVG line art, drawn in the current colour
// (the theme's accent), decorative (aria-hidden). `Ganesha` is the couple-supplied motif without
// its background; its halo arch can be left out for themes that draw their own arch.

type Props = { className?: string };

const base = {
  "aria-hidden": true,
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

export function Ganesha({ className, arch = true }: Props & { arch?: boolean }) {
  return (
    // Drawn on a 200 box and shown at 56 to 72px, so the strokes are about twice the source art's
    // to stay visible at that size.
    <svg {...base} viewBox="0 0 200 200" strokeWidth={4.4} className={className}>
      {arch && (
        <>
          <path d="M28 190 V100 A72 72 0 0 1 172 100 V190" />
          <path d="M38 190 V100 A62 62 0 0 1 162 100 V190" strokeWidth={2} />
        </>
      )}
      <path d="M80 52 L84 36 L92 46 L100 28 L108 46 L116 36 L120 52 Z" />
      <circle cx="100" cy="40" r="2.4" fill="currentColor" />
      <path d="M72 62 C40 50 28 92 44 124 C54 142 70 140 76 126" />
      <path d="M128 62 C160 50 172 92 156 124 C146 142 130 140 124 126" />
      <path d="M62 76 C54 92 56 108 64 118" strokeWidth={2} />
      <path d="M138 76 C146 92 144 108 136 118" strokeWidth={2} />
      <path d="M72 62 C72 52 128 52 128 62 C132 88 124 112 112 122 L88 122 C76 112 68 88 72 62 Z" />
      <path d="M100 66 V78" strokeWidth={4} />
      <path d="M92 70 C96 64 104 64 108 70" strokeWidth={2.4} />
      <path d="M82 88 Q88 84 94 88 M106 88 Q112 84 118 88" strokeWidth={3.6} />
      <path d="M94 96 C90 124 96 146 108 152 C122 158 134 148 130 136 C127 128 118 130 120 138" />
      <path d="M106 96 C106 118 108 132 112 140" strokeWidth={2} />
      <path d="M90 114 C80 124 76 136 84 142" strokeWidth={3.6} />
      <path d="M70 126 C52 140 52 168 60 190" />
      <path d="M130 126 C148 140 148 168 140 190" />
      <path d="M80 134 C90 146 110 146 120 134" strokeWidth={2} />
      <path d="M70 190 C74 178 86 178 100 190 C114 178 126 178 130 190" />
    </svg>
  );
}

export function Kalash({ className }: Props) {
  return (
    <svg {...base} viewBox="0 0 64 64" className={className}>
      <path d="M32 5c-4 5-4 9 0 12 4-3 4-7 0-12Z" />
      <path d="M22 18c0 4 20 4 20 0M26 21c-2 6-12 10-12 24 0 8 8 14 18 14s18-6 18-14c0-14-10-18-12-24" />
      <path d="M20 34c8 5 16 5 24 0" />
      <circle cx="32" cy="44" r="3" />
    </svg>
  );
}

export function LotusMark({ className }: Props) {
  return (
    <svg {...base} viewBox="0 0 64 64" className={className}>
      <path d="M32 12c-8 8-8 22 0 30 8-8 8-22 0-30Z" />
      <path d="M32 44c-12 0-22-8-24-20 10 0 18 6 24 20Zm0 0c12 0 22-8 24-20-10 0-18 6-24 20Z" />
      <path d="M12 50c10 6 30 6 40 0" />
    </svg>
  );
}

export function Om({ className }: Props) {
  return (
    <svg {...base} viewBox="0 0 64 64" className={className}>
      <path d="M20 22c6-6 18-4 16 4-2 6-12 6-14 12-2 8 8 14 16 8 6-5 4-14-2-14-4 0-8 4-6 8" />
      <path d="M38 24c4-2 10-2 14 2 3 3 2 8 0 10" />
      <path d="M44 14c3 2 6 2 8 0" />
      <circle cx="50" cy="9" r="1.6" fill="currentColor" />
    </svg>
  );
}

export function Cross({ className }: Props) {
  return (
    <svg {...base} viewBox="0 0 64 64" className={className}>
      <path d="M32 8v48M18 24h28" />
      <path d="M28 8h8M18 20v8M46 20v8M28 56h8" strokeWidth={1.4} />
    </svg>
  );
}

export function Rings({ className }: Props) {
  return (
    <svg {...base} viewBox="0 0 64 64" className={className}>
      <circle cx="24" cy="38" r="14" />
      <circle cx="40" cy="38" r="14" />
      <path d="M32 10l4 5-4 5-4-5Z" />
    </svg>
  );
}

export function Dove({ className }: Props) {
  return (
    <svg {...base} viewBox="0 0 64 64" className={className}>
      <path d="M8 36c8 2 14-2 18-8 4 4 10 4 14 2 2-6 8-8 14-6-2 4-4 6-8 8 2 8-6 16-16 16-8 0-14-4-22-12Z" />
      <path d="M26 28c-2-8 2-14 8-16-2 6 0 10 6 18" />
      <circle cx="49" cy="26" r="1" fill="currentColor" />
    </svg>
  );
}

export function LeafMark({ className }: Props) {
  return (
    <svg {...base} viewBox="0 0 64 64" className={className}>
      <path d="M14 50C10 28 28 10 52 12c2 24-14 42-38 38Z" />
      <path d="M14 50C26 38 36 28 46 18" />
    </svg>
  );
}

const MARKS: Record<
  Exclude<Symbol_, "none">,
  (p: Props & { arch?: boolean }) => React.JSX.Element
> = {
  kalash: Kalash,
  lotus: LotusMark,
  om: Om,
  ganesha: Ganesha,
  cross: Cross,
  rings: Rings,
  dove: Dove,
  leaf: LeafMark,
};

/** Just the drawing, at the size of its box (the settings picker's previews). */
export function SymbolGlyph({
  symbol,
  className,
}: {
  symbol: Exclude<Symbol_, "none">;
  className?: string;
}) {
  const Mark = MARKS[symbol];
  return <Mark className={className} />;
}

/** The symbol above the names: 56px on a phone, 72px from a tablet up, in the accent colour. */
export function SymbolMark({
  symbol,
  arch = true,
  className = "",
}: {
  symbol: Exclude<Symbol_, "none">;
  arch?: boolean;
  className?: string;
}) {
  const Mark = MARKS[symbol];
  return (
    <span
      data-symbol={symbol}
      className={`mx-auto mb-4 flex h-14 w-14 shrink-0 items-center justify-center text-(--site-accent) sm:h-[72px] sm:w-[72px] ${className}`}
    >
      <Mark arch={arch} className="h-full w-full" />
    </span>
  );
}
