import type { ReactNode } from "react";

export const card = "rounded-card border border-border bg-surface p-5 shadow-2xs sm:p-6";

/** A titled card of the Website page. */
export function Card({
  title,
  aside,
  children,
  id,
}: {
  title: ReactNode;
  /** Sits next to the title (a status chip). */
  aside?: ReactNode;
  children: ReactNode;
  id?: string;
}) {
  return (
    <section className={card} aria-labelledby={id ? `${id}-title` : undefined} id={id}>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h2 id={id ? `${id}-title` : undefined} className="font-display text-xl text-ink">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** A small rounded label. `lilac` for good news, `plain` for neutral. */
export function Chip({
  children,
  tone = "lilac",
}: {
  children: ReactNode;
  tone?: "lilac" | "plain";
}) {
  return (
    <span
      className={`inline-flex h-7 items-center rounded-full px-3 text-xs font-medium ${
        tone === "lilac"
          ? "bg-lilac text-plum"
          : "border border-border bg-surface text-ink-secondary"
      }`}
    >
      {children}
    </span>
  );
}

export const ADMIN_ONLY = "Only Admins can change this.";
