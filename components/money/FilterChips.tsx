import type { ReactNode } from "react";
import { CloseOutlineIcon } from "@/components/icons";

type Props<K extends string> = {
  chips: { key: K; label: string }[];
  /** Takes one active filter off (a chip's ×). */
  onRemove: (key: K) => void;
  onClear: () => void;
  /** A line beside the chips, such as "12 return gifts are still to be given". */
  aside?: ReactNode;
};

/** One lilac chip for each active filter, then "Clear filters". Shared by Expenses and Gifts. */
export function FilterChips<K extends string>({ chips, onRemove, onClear, aside }: Props<K>) {
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Active filters" role="group">
      {chips.map((chip) => (
        <span
          key={chip.key}
          className="inline-flex max-w-full items-center gap-1 rounded-full bg-lilac py-1 pr-1 pl-3 text-xs font-medium text-plum"
        >
          <span className="truncate">{chip.label}</span>
          <button
            type="button"
            aria-label={`Remove filter ${chip.label}`}
            onClick={() => onRemove(chip.key)}
            className="flex size-6 items-center justify-center rounded-full hover:bg-plum/10"
          >
            <CloseOutlineIcon className="size-4" />
          </button>
        </span>
      ))}
      <button
        type="button"
        onClick={onClear}
        className="flex min-h-11 items-center px-1 text-[13px] text-ink-secondary underline underline-offset-4 hover:text-ink"
      >
        Clear filters
      </button>
      {aside && <span className="text-[13px] text-ink-secondary sm:ml-auto">{aside}</span>}
    </div>
  );
}
