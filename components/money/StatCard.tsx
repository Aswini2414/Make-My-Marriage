import type { ReactNode } from "react";

const card = "rounded-card border border-border bg-surface p-4 shadow-card sm:p-5";
const label = "mb-1.5 block text-xs text-ink-secondary";
const value = "block text-[22px] leading-snug font-medium tracking-tight text-ink tabular-nums";

/** One of the four numbers above a Money list. `muted` greys a "None yet". */
export function StatCard({
  label: text,
  children,
  muted,
  wrap,
}: {
  label: string;
  children: ReactNode;
  muted?: boolean;
  wrap?: boolean;
}) {
  return (
    <div className={card}>
      <span className={label}>{text}</span>
      <span
        className={`${value} ${muted ? "text-ink-secondary" : ""} ${wrap ? "break-words" : ""}`}
      >
        {children}
      </span>
    </div>
  );
}

/** The grid the cards sit in: two per row on phones, four from lg. */
export function StatGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">{children}</div>;
}
