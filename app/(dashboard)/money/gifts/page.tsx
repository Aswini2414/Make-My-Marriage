import type { Metadata } from "next";
import { MoneyHeader } from "@/components/money/MoneyHeader";
import { pageMember } from "@/lib/page-access";

export const metadata: Metadata = { title: "Gifts" };

// The Gifts tab arrives in step 5C. The API is ready; only the page is missing.
export default async function GiftsPage() {
  await pageMember();
  return (
    <main className="flex flex-1 flex-col gap-6 px-4 py-6 sm:gap-8 sm:p-8">
      <MoneyHeader active="gifts" />
      <div className="mx-auto my-4 w-full max-w-[460px] rounded-card border border-border bg-surface p-8 text-center shadow-card sm:p-12">
        <h2 className="font-display text-[28px] leading-tight text-ink">
          Gifts arrive in the <em className="text-champagne-deep">next update</em>
        </h2>
        <p className="mt-2 text-sm text-ink-secondary">
          Your expenses are ready on the Expenses tab.
        </p>
      </div>
    </main>
  );
}
