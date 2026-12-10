"use client";

import Link from "next/link";
import { Button, ButtonLink } from "@/components/Button";
import { PlusBoldIcon, StorefrontIcon } from "@/components/icons";

/** The wedding has no vendors at all. */
export function VendorsEmpty({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="mx-auto my-4 flex w-full max-w-[460px] flex-col items-center rounded-card border border-border bg-surface p-8 text-center shadow-card sm:p-12">
      <div className="mb-5 flex size-12 items-center justify-center rounded-full bg-lilac text-plum">
        <StorefrontIcon className="size-6" />
      </div>
      <h2 className="mb-2 font-display text-[32px] leading-tight text-ink">
        No vendors <em className="text-champagne-deep">yet</em>
      </h2>
      <p className="mb-7 text-sm leading-relaxed text-ink-secondary">
        Find photographers, caterers and more, or add the ones you already know.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <ButtonLink href="/vendors/find" variant="secondary" size="lg">
          Find vendors
        </ButtonLink>
        <Button size="lg" data-focus-return="add" onClick={onAdd}>
          <PlusBoldIcon className="size-4" />
          Add vendor
        </Button>
      </div>
    </div>
  );
}

/** The 6C placeholder. */
export function FindVendorsSoon() {
  return (
    <div className="mx-auto my-4 flex w-full max-w-[460px] flex-col items-center rounded-card border border-border bg-surface p-8 text-center shadow-card sm:p-12">
      <div className="mb-5 flex size-12 items-center justify-center rounded-full bg-lilac text-plum">
        <StorefrontIcon className="size-6" />
      </div>
      <h2 className="mb-2 font-display text-[28px] leading-tight text-ink">
        Find vendors <em className="text-champagne-deep">soon</em>
      </h2>
      <p className="mb-6 text-sm leading-relaxed text-ink-secondary">
        Find vendors arrives in the next update.
      </p>
      <Link
        href="/vendors"
        className="text-[13px] text-ink-secondary underline underline-offset-4 hover:text-ink"
      >
        Back to your vendors
      </Link>
    </div>
  );
}
