import Link from "next/link";
import type { ReactNode } from "react";

/** "Your money", the subtitle, the Expenses / Gifts switch and the page's actions. */
export function MoneyHeader({
  active,
  title,
  subtitle,
  children,
}: {
  active: "expenses" | "gifts";
  /** The heading; "Your *money*" when left out. */
  title?: ReactNode;
  subtitle?: string;
  /** The buttons on the right (export and add). */
  children?: ReactNode;
}) {
  const tab = (on: boolean) =>
    `flex h-9 items-center rounded-full px-5 text-[13px] font-medium transition-colors ${
      on ? "border border-border bg-lilac text-plum" : "text-ink-body hover:text-ink"
    }`;
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-4xl leading-tight text-plum sm:text-[42px]">
          {title ?? (
            <>
              Your <em className="text-champagne-deep">money</em>
            </>
          )}
        </h1>
        <p className="mt-2 text-sm text-ink-secondary">
          {subtitle ??
            "A simple log of what the wedding has cost, and the gifts you have received."}
        </p>
        <nav
          aria-label="Money sections"
          className="mt-5 inline-flex items-center rounded-full border border-border bg-surface p-1"
        >
          <Link
            href="/money"
            aria-current={active === "expenses" ? "page" : undefined}
            className={tab(active === "expenses")}
          >
            Expenses
          </Link>
          <Link
            href="/money/gifts"
            aria-current={active === "gifts" ? "page" : undefined}
            className={tab(active === "gifts")}
          >
            Gifts
          </Link>
        </nav>
      </div>
      {children && (
        <div className="flex flex-wrap items-center gap-2 pt-1 sm:gap-3">{children}</div>
      )}
    </div>
  );
}
