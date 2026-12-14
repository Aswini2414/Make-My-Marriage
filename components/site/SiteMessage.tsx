import type { ReactNode } from "react";

/** The calm one-sentence page: not available, or too busy. In the app's own neutral colours. */
export function SiteMessage({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-full flex-1 flex-col items-center justify-center gap-5 bg-ivory px-8 py-16 text-center">
      <svg
        aria-hidden="true"
        width="40"
        height="28"
        viewBox="0 0 40 28"
        fill="none"
        className="text-champagne"
        stroke="currentColor"
        strokeWidth="1.2"
      >
        <path d="M20 4c-4 7-4 14 0 18 4-4 4-11 0-18Z" />
        <path d="M20 22c-7-2-11-8-10-14 4 3 7 8 10 14Z" />
        <path d="M20 22c7-2 11-8 10-14-4 3-7 8-10 14Z" />
        <path d="M20 23c-9 0-15-4-16-9 5 2 11 5 16 9Zm0 0c9 0 15-4 16-9-5 2-11 5-16 9Z" />
      </svg>
      <h1 className="max-w-md font-display text-2xl sm:text-3xl">{children}</h1>
    </main>
  );
}
