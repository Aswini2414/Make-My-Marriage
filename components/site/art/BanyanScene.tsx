/**
 * The hero when there is no cover photo: two people holding hands under a banyan tree, with
 * leaves and a rising sun. `line` draws it in thin lines, for the modern themes.
 */
export function BanyanScene({ line = false, className }: { line?: boolean; className?: string }) {
  const wash = (opacity: number) => (line ? 0 : opacity);
  return (
    <svg aria-hidden="true" viewBox="0 0 280 210" fill="none" className={className}>
      <circle
        cx="140"
        cy="135"
        r="46"
        fill="var(--site-accent)"
        fillOpacity={wash(0.22)}
        stroke={line ? "var(--site-accent)" : "none"}
      />
      <circle cx="140" cy="135" r="32" fill="var(--site-accent)" fillOpacity={wash(0.35)} />
      <path
        d="M45 85C35 45 85 15 140 15s105 30 95 70c-15 15-50 10-95 10s-80 5-95-10Z"
        fill="var(--site-accent-text)"
        fillOpacity={wash(0.2)}
        stroke="var(--site-accent-text)"
      />
      <g stroke="var(--site-accent-text)">
        <path d="M85 92c0 28-3 53-3 78M195 92c0 28 3 53 3 78" strokeDasharray="3 2" />
        <path d="M66 58c6-8 16-8 20 0-8 5-14 4-20 0Zm120-12c6-8 16-8 20 0-8 5-14 4-20 0Zm-62 2c5-7 14-7 18 0-7 4-13 4-18 0Z" />
        <path d="M30 170q110-5 220 0" />
      </g>
      <path
        d="M134 95l-4 75M146 95l4 75"
        stroke="var(--site-text)"
        strokeWidth={line ? 1.2 : 3.5}
        strokeLinecap="round"
      />
      <g
        fill="var(--site-text)"
        fillOpacity={line ? 0 : 1}
        stroke="var(--site-text)"
        strokeWidth={line ? 1.2 : 0}
      >
        <circle cx="122" cy="130" r="6.5" />
        <path d="M114 170l2-30c0-3 12-3 12 0l2 30Z" />
        <circle cx="158" cy="132" r="6" />
        <path d="M150 170l2-28c0-3 12-3 12 0l2 28Z" />
      </g>
      <path
        d="M128 146q12 6 24 0"
        stroke="var(--site-text)"
        strokeWidth={line ? 1.2 : 2.5}
        strokeLinecap="round"
      />
    </svg>
  );
}
