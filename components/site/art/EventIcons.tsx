import type { ReactNode } from "react";
import type { EventKind } from "@/modules/website/themes";

// One small outline icon per kind of event, drawn in `currentColor` (the medallion sets it).

const ICONS: Record<EventKind, ReactNode> = {
  // A bowl of turmeric with a mound and a few specks.
  haldi: (
    <>
      <path d="M3.5 12.5h17a8.5 8 0 0 1-17 0Z" />
      <path d="M7 12.5c.8-3 2.6-4.6 5-4.6s4.2 1.6 5 4.6" />
      <path d="M9 18.2 8 20.5M15 18.2l1 2.3M12 3.5v1.6M7.8 5 8.8 6.2M16.2 5 15.2 6.2" />
    </>
  ),
  // A mehendi cone with the swirl it draws.
  mehendi: (
    <>
      <path d="M12 3.2 6.8 16.5h10.4Z" />
      <path d="M9.4 16.5v3a2.6 1.6 0 0 0 5.2 0v-3" />
      <path d="M12 7.5c1.8 0 2.2 1.8 1.2 2.7s-2.6.4-2.4-1" />
    </>
  ),
  // A dholak: the drum body with its lacing.
  sangeet: (
    <>
      <ellipse cx="5" cy="12" rx="2" ry="5.2" />
      <ellipse cx="19" cy="12" rx="2" ry="5.2" />
      <path d="M5 6.8c4.5 1.8 9.5 1.8 14 0M5 17.2c4.5-1.8 9.5-1.8 14 0" />
      <path d="M9 8.2 11 15.8M13 8.2l2 7.6M7.2 9.4l2 5" />
    </>
  ),
  // A kalash: the pot, its leaves and the coconut.
  wedding: (
    <>
      <path d="M8.2 10.5h7.6c1.6 1.6 2.2 3.6 1.6 5.6-.8 2.4-3 3.4-5.4 3.4s-4.6-1-5.4-3.4c-.6-2 0-4 1.6-5.6Z" />
      <path d="M7.2 10.5h9.6M9 21h6" />
      <circle cx="12" cy="6.6" r="2.4" />
      <path d="M9.2 9.6C7.6 8.4 7 6.8 7.4 5.4 9.2 5.8 10 7.4 9.2 9.6ZM14.8 9.6c1.6-1.2 2.2-2.8 1.8-4.2-1.8.4-2.6 2-1.8 4.2Z" />
    </>
  ),
  // A string of lights across the top.
  reception: (
    <>
      <path d="M2.5 5.5c4 3 15 3 19 0" />
      {[4.2, 8.4, 12, 15.6, 19.8].map((x, i) => (
        <g key={x}>
          <path d={`M${x} ${[7.6, 9.3, 9.8, 9.3, 7.6][i]}v1.6`} />
          <circle cx={x} cy={[11.8, 13, 13.4, 13, 11.8][i]} r="1.9" />
        </g>
      ))}
      <path d="M9.5 20.5h5M12 17.5v3" />
    </>
  ),
  // A small church with a spire and a cross.
  church: (
    <>
      <path d="M12 2.5v4M10.4 4.1h3.2" />
      <path d="M12 6.5 7.8 10v10.5h8.4V10Z" />
      <path d="M3.5 20.5V13l4.3-3M20.5 20.5V13L16.2 10M2.5 20.5h19" />
      <path d="M10.2 20.5v-4.2a1.8 1.8 0 0 1 3.6 0v4.2" />
    </>
  ),
  // The neutral one: a small flower.
  default: (
    <>
      <circle cx="12" cy="12" r="2.2" />
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse key={a} cx="12" cy="6.4" rx="2.3" ry="3.6" transform={`rotate(${a} 12 12)`} />
      ))}
    </>
  ),
};

/** The icon for a kind of event. Decorative: the event's name is beside it. */
export function EventIcon({ kind, className = "size-6" }: { kind: EventKind; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      data-event-icon={kind}
    >
      {ICONS[kind]}
    </svg>
  );
}
