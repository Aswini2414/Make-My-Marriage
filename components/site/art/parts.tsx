import { Strip, Svg } from "./kit";

// Pieces several themes use. They are drawn in the theme's decoration colours (--site-deco-a is
// the main one, b the second, c a small accent), so each theme gets its own colouring. Imported
// by the theme files; never by a client component.

const A = "var(--site-deco-a)";
const B = "var(--site-deco-b)";
const C = "var(--site-deco-c)";
const GREEN = "var(--site-secondary)";

/** A temple band: small steps in two colours. */
export function StepBand({ id, className = "size-full" }: { id: string; className?: string }) {
  return (
    <Strip id={id} w={28} h={14} className={className}>
      <rect width="28" height="14" fill={A} />
      <path d="M0 14 7 3l7 11 7-11 7 11Z" fill={C} />
      <rect width="28" height="2" fill={B} />
    </Strip>
  );
}

/** A kolam border: a row of dotted diamonds. */
export function KolamBand({ id, className = "size-full" }: { id: string; className?: string }) {
  return (
    <Strip id={id} w={44} h={24} className={className}>
      <path d="M22 3 40 12 22 21 4 12Z" fill="none" stroke={B} strokeWidth="1.6" />
      <path d="M22 8 32 12 22 16 12 12Z" fill={C} opacity=".8" />
      <circle cx="22" cy="12" r="1.6" fill={A} />
      <circle cx="0" cy="12" r="2" fill={B} />
    </Strip>
  );
}

/** Strings of small bells hanging from a thread. */
export function BellString({ id, className = "size-full" }: { id: string; className?: string }) {
  return (
    <Strip id={id} w={56} h={80} className={className}>
      <path d="M0 8Q28 18 56 8" fill="none" stroke={B} strokeWidth="1.6" />
      <path d="M28 14v22" stroke={B} strokeWidth="1.2" />
      <path d="M21 52c0-12 14-12 14 0v6H21Z" fill={B} stroke={A} strokeWidth="1" />
      <circle cx="28" cy="61" r="2.4" fill={A} />
      <path d="M8 11v14M48 11v14" stroke={B} strokeWidth="1" />
      <circle cx="8" cy="30" r="4" fill={C} stroke={A} strokeWidth=".8" />
      <circle cx="48" cy="30" r="4" fill={C} stroke={A} strokeWidth=".8" />
    </Strip>
  );
}

/** A strand of round flowers, hanging down. */
export function FlowerStrand({ id, className = "size-full" }: { id: string; className?: string }) {
  return (
    <Strip id={id} w={32} h={38} vertical className={className}>
      <path d="M16 0v38" stroke={GREEN} strokeWidth="1.4" />
      <circle cx="16" cy="19" r="9" fill={B} />
      <circle cx="16" cy="19" r="6" fill={C} />
      <circle cx="16" cy="19" r="2.6" fill={A} />
    </Strip>
  );
}

/** A brass lamp with its flame. */
export function Lamp({ className = "h-20 w-auto" }: { className?: string }) {
  return (
    <Svg viewBox="0 0 44 90" className={className}>
      <circle cx="22" cy="12" r="12" fill={C} opacity=".45" />
      <path d="M22 2c4 6 5 10 0 14-5-4-4-8 0-14Z" fill="#E8A33D" />
      <path d="M10 22h24l-4 8H14Z" fill={B} stroke={A} strokeWidth="1" />
      <path d="M20 30h4v26h-4Z" fill={B} />
      <path d="M12 56c2-6 18-6 20 0l4 12H8Z" fill={B} stroke={A} strokeWidth="1" />
      <path d="M6 68h32l2 16H4Z" fill={A} stroke={B} strokeWidth="1" />
    </Svg>
  );
}

/** A thin gold rule with a small centre mark, for dividers and footers. */
export function RuleMark({ className = "h-7 w-72" }: { className?: string }) {
  return (
    <Svg viewBox="0 0 360 28" className={className}>
      <path d="M0 14h150M210 14h150" stroke={C} strokeWidth="1.2" />
      <path d="M180 4l10 10-10 10-10-10Z" fill={C} />
      <path d="M180 9l5 5-5 5-5-5Z" fill={A} />
      {[140, 160, 200, 220].map((x) => (
        <circle key={x} cx={x} cy="14" r="3" fill={B} />
      ))}
    </Svg>
  );
}

/** Eucalyptus or olive: a stem with paired leaves, in the theme's colours. */
export function Sprig({
  className = "h-24 w-auto",
  flip = false,
}: {
  className?: string;
  flip?: boolean;
}) {
  return (
    <Svg viewBox="0 0 60 120" className={className}>
      <g transform={flip ? "translate(60 0) scale(-1 1)" : undefined}>
        <path
          d="M30 118C30 80 34 40 44 4"
          fill="none"
          stroke={A}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        {[96, 78, 60, 42, 26, 12].map((y, i) => (
          <g key={y}>
            <ellipse
              cx={22 + i * 2}
              cy={y}
              rx="9"
              ry="4.6"
              fill={B}
              opacity=".9"
              transform={`rotate(-30 ${22 + i * 2} ${y})`}
            />
            <ellipse
              cx={42 + i * 1.4}
              cy={y - 6}
              rx="9"
              ry="4.6"
              fill={C}
              opacity=".85"
              transform={`rotate(28 ${42 + i * 1.4} ${y - 6})`}
            />
          </g>
        ))}
      </g>
    </Svg>
  );
}
