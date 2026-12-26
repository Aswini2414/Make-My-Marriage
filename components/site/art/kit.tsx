import type { CSSProperties, ReactNode } from "react";

// Small building blocks for the theme artwork. Server components; nothing here is interactive.

/** An absolutely placed decoration: hidden from assistive technology, never catches a click. */
export function Deco({
  className = "",
  hideOnPhone = false,
  style,
  children,
}: {
  className?: string;
  /** Under 768 px the piece is not drawn (side garlands, large corners). */
  hideOnPhone?: boolean;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <div
      aria-hidden="true"
      data-deco
      style={style}
      className={`pointer-events-none absolute ${hideOnPhone ? "max-md:hidden" : ""} ${className}`}
    >
      {children}
    </div>
  );
}

/** An inline decorative SVG sized by its box. */
export function Svg({
  viewBox,
  className = "",
  preserve = "xMidYMid meet",
  children,
}: {
  viewBox: string;
  className?: string;
  preserve?: string;
  children: ReactNode;
}) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox={viewBox}
      preserveAspectRatio={preserve}
      className={`pointer-events-none ${className}`}
    >
      {children}
    </svg>
  );
}

/** The `<defs>` holder: present in the page but not displayed (symbols, gradients). */
export function DefsHolder({ children }: { children: ReactNode }) {
  return (
    <svg aria-hidden="true" focusable="false" width="0" height="0" className="absolute size-0">
      <defs>{children}</defs>
    </svg>
  );
}

export type DriftItem = {
  /** Left position in %, and the first top position in %: also where it rests when still. */
  x: number;
  y: number;
  /** Seconds for one fall, and the start delay (negative: already in motion). */
  dur: number;
  delay: number;
  /** Sideways drift in px and the size in px. */
  dx: number;
  size: number;
  rot?: number;
  node: ReactNode;
};

/**
 * Falling or drifting decoration. Each item is moved with `transform` and `opacity` only (the
 * keyframes are in globals.css, switched on only when the visitor has not asked for less
 * motion); without motion they rest where `x` and `y` put them. At most 12 items: the last six
 * are not drawn on phones.
 */
export function Drift({ items }: { items: DriftItem[] }) {
  if (items.length > 12) throw new Error("Drift: at most 12 items");
  return (
    <div
      aria-hidden="true"
      data-deco
      data-drift
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {items.map((item, i) => (
        <span
          key={i}
          data-drift-item
          style={
            {
              left: `${item.x}%`,
              top: `${item.y}%`,
              width: item.size,
              height: item.size,
              "--dur": `${item.dur}s`,
              "--delay": `${item.delay}s`,
              "--dx": `${item.dx}px`,
              "--rot": `${item.rot ?? 0}deg`,
            } as CSSProperties
          }
          className={`site-drift absolute block ${i >= 6 ? "max-md:hidden" : ""}`}
        >
          {item.node}
        </span>
      ))}
    </div>
  );
}

/** Twelve or fewer drift items from a short recipe: spread out evenly, no randomness. */
export function spreadDrift(count: number, make: (i: number) => ReactNode, size = 18): DriftItem[] {
  return Array.from({ length: count }, (_, i) => ({
    x: 6 + ((i * 83) % 88),
    y: 4 + ((i * 37) % 60),
    dur: 14 + (i % 5) * 3,
    delay: -((i * 2.3) % 14),
    dx: (i % 2 ? 1 : -1) * (14 + (i % 3) * 8),
    size: size + (i % 3) * 4,
    rot: (i * 47) % 90,
    node: make(i),
  }));
}

/** A sparkle (four-point star) for a twinkle. */
export const sparkle = (fill: string) => (
  <svg viewBox="0 0 24 24" className="size-full">
    <path d="M12 1l2.2 8.8L23 12l-8.8 2.2L12 23l-2.2-8.8L1 12l8.8-2.2Z" fill={fill} />
  </svg>
);

/** A petal. */
export const petal = (fill: string, stroke?: string) => (
  <svg viewBox="0 0 24 24" className="size-full">
    <path
      d="M12 2c6 4 8 12 0 20C4 14 6 6 12 2Z"
      fill={fill}
      stroke={stroke}
      strokeWidth={stroke ? 1 : 0}
    />
  </svg>
);

/** A small gold-and-colour flower of five rounded petals, for garlands. */
export function Bloom({ petals, heart, r = 5 }: { petals: string; heart: string; r?: number }) {
  return (
    <g>
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse
          key={a}
          cx="0"
          cy={-r}
          rx={r * 0.62}
          ry={r * 0.95}
          fill={petals}
          transform={`rotate(${a})`}
        />
      ))}
      <circle r={r * 0.4} fill={heart} />
    </g>
  );
}

/** A leaf for garlands and sprigs, pointing up from the origin. */
export const Leaf = ({ fill, s = 1 }: { fill: string; s?: number }) => (
  <path d="M0 0C-5-6-4-13 0-18 4-13 5-6 0 0Z" fill={fill} transform={`scale(${s})`} />
);

/**
 * A garland along a curve: a thread with flowers set along it. `path` is the thread, `points` the
 * places along it for the flowers (the caller knows the curve, so no maths here).
 */
export function Strand({
  path,
  thread,
  width = 1.4,
  children,
}: {
  path: string;
  thread: string;
  width?: number;
  children: ReactNode;
}) {
  return (
    <>
      <path d={path} fill="none" stroke={thread} strokeWidth={width} strokeLinecap="round" />
      {children}
    </>
  );
}

/** Points along a vertical line, evenly spaced, for side strands. */
export const along = (count: number, start: number, step: number) =>
  Array.from({ length: count }, (_, i) => start + i * step);

/**
 * A tile repeated across (or down) a box: a border, a garland, a swag. The pattern repeats at its
 * own size, so nothing is stretched whatever the width.
 */
export function Strip({
  id,
  w,
  h,
  vertical = false,
  className = "size-full",
  children,
}: {
  id: string;
  w: number;
  h: number;
  vertical?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const box = vertical ? [w, 600] : [2000, h];
  return (
    <Svg
      viewBox={`0 0 ${box[0]} ${box[1]}`}
      preserve={vertical ? "xMidYMin slice" : "xMidYMin slice"}
      className={className}
    >
      <defs>
        <pattern id={id} width={w} height={h} patternUnits="userSpaceOnUse">
          {children}
        </pattern>
      </defs>
      <rect width={box[0]} height={box[1]} fill={`url(#${id})`} />
    </Svg>
  );
}
