"use client";

import { Button } from "@/components/Button";
import { GiftIcon, PlusBoldIcon } from "@/components/icons";

/** The wedding has no gifts at all. */
export function GiftsEmpty({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="mx-auto my-4 flex w-full max-w-[460px] flex-col items-center rounded-card border border-border bg-surface p-8 text-center shadow-card sm:p-12">
      <div className="mb-5 flex size-12 items-center justify-center rounded-full bg-lilac text-plum">
        <GiftIcon className="size-6" />
      </div>
      <h2 className="mb-2 font-display text-[32px] leading-tight text-ink">
        No gifts <em className="text-champagne-deep">yet</em>
      </h2>
      <p className="mb-7 text-sm leading-relaxed text-ink-secondary">
        Note down gifts and cash as they arrive, and keep track of the return gift you give back.
      </p>
      <Button size="lg" data-focus-return="add" onClick={onAdd}>
        <PlusBoldIcon className="size-4" />
        Add gift
      </Button>
    </div>
  );
}
