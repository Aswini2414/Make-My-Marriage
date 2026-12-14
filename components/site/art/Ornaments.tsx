// The site's nature illustrations: our own small inline SVGs, decorative (aria-hidden), coloured
// from the theme's CSS variables.

/** One 180px stretch of a mango-leaf and marigold string; the pattern repeats it at true size. */
function MarigoldSegment() {
  return (
    <>
      <path d="M0 6 Q45 26 90 12 Q135 26 180 6" fill="none" stroke="var(--site-accent)" />
      <g fill="var(--site-secondary)" stroke="var(--site-accent)" strokeWidth="0.8">
        <path d="M45 18c-8 16-4 24 2 28 6-4 10-12-2-28Z" />
        <path d="M135 18c-8 16-4 24 2 28 6-4 10-12-2-28Z" />
        <path d="M90 14c-6 12-3 19 1 22 5-3 8-10-1-22Z" />
      </g>
      <g fill="var(--site-marigold)" stroke="var(--site-accent)" strokeWidth="0.8">
        <circle cx="22" cy="14" r="6" />
        <circle cx="68" cy="17" r="5" />
        <circle cx="112" cy="17" r="5" />
        <circle cx="158" cy="14" r="6" />
      </g>
    </>
  );
}

function Jasmine({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g fill="var(--site-jasmine)" stroke="var(--site-accent)" strokeWidth="0.8">
        {[0, 72, 144, 216, 288].map((a) => (
          <ellipse key={a} cx="0" cy="-5" rx="2.6" ry="5" transform={`rotate(${a})`} />
        ))}
      </g>
      <circle r="1.6" fill="var(--site-accent)" />
    </g>
  );
}

/** The softer jasmine vine. */
function JasmineSegment() {
  return (
    <>
      <path d="M0 14 Q45 30 90 14 T180 14" fill="none" stroke="var(--site-secondary)" />
      <g fill="var(--site-secondary)" opacity="0.75">
        <path d="M30 21c2 12 9 15 15 14-1-7-6-12-15-14Z" />
        <path d="M118 9c2-8 9-9 14-7-2 5-6 8-14 7Z" />
        <path d="M150 7c4 10 11 12 16 10-3-6-8-9-16-10Z" />
      </g>
      <Jasmine x={58} y={24} />
      <Jasmine x={90} y={14} />
      <Jasmine x={142} y={8} />
    </>
  );
}

export function Garland({ kind }: { kind: "marigold" | "jasmine" }) {
  const id = `garland-${kind}`;
  return (
    <svg aria-hidden="true" width="100%" height="48" className="block">
      <defs>
        <pattern id={id} width="180" height="48" patternUnits="userSpaceOnUse">
          {kind === "marigold" ? <MarigoldSegment /> : <JasmineSegment />}
        </pattern>
      </defs>
      <rect width="100%" height="48" fill={`url(#${id})`} />
    </svg>
  );
}

export function LotusDivider() {
  return (
    <div aria-hidden="true" className="flex items-center justify-center gap-4 px-8">
      <span className="h-px w-16 bg-(--site-accent)/40 sm:w-32" />
      <svg width="32" height="24" viewBox="0 0 40 28" fill="none" stroke="var(--site-accent)">
        <g fill="var(--site-secondary)" fillOpacity="0.12" strokeWidth="1.2">
          <path d="M20 4c-4 7-4 14 0 18 4-4 4-11 0-18Z" />
          <path d="M20 22c-7-2-11-8-10-14 4 3 7 8 10 14Z" />
          <path d="M20 22c7-2 11-8 10-14-4 3-7 8-10 14Z" />
        </g>
        <g stroke="var(--site-secondary)">
          <path d="M20 23c-9 0-15-4-16-9 5 2 11 5 16 9Z" />
          <path d="M20 23c9 0 15-4 16-9-5 2-11 5-16 9Z" />
        </g>
      </svg>
      <span className="h-px w-16 bg-(--site-accent)/40 sm:w-32" />
    </div>
  );
}

export function JasmineSprig({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" width="40" height="40" viewBox="0 0 40 40" className={className}>
      <path d="M8 36 Q18 26 24 12" fill="none" stroke="var(--site-secondary)" />
      <path d="M15 28c-7 0-10-4-10-8 5 0 9 3 10 8Z" fill="var(--site-secondary)" opacity="0.7" />
      <Jasmine x={25} y={11} />
      <Jasmine x={30} y={23} />
    </svg>
  );
}

export function OliveBranch({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      width="64"
      height="32"
      viewBox="0 0 64 32"
      fill="none"
      stroke="var(--site-accent-text)"
      className={className}
    >
      <path d="M4 26Q32 18 58 6" />
      <path d="M18 22c-4-7 1-12 6-8-2 5-5 7-6 8Z" />
      <path d="M32 17c-4-7 1-12 6-8-2 5-5 7-6 8Z" />
      <path d="M45 12c-3-6 2-10 6-7-2 4-5 6-6 7Z" />
      <path d="M26 20c3 5 9 5 10 0-4-1-8-1-10 0Z" stroke="var(--site-accent)" />
    </svg>
  );
}

export function SingleLeaf({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="var(--site-accent-text)"
      className={className}
    >
      <path d="M12 3C7 8 7 16 12 20c5-4 5-12 0-17Z" />
      <path d="M12 5v16" />
    </svg>
  );
}
