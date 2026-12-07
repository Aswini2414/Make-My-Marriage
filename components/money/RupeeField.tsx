"use client";

import { describe, FieldFrame, inputClass } from "@/components/form/Field";

type Props = {
  id: string;
  label?: string;
  /** What was typed, such as "1,20,000". */
  value: string;
  error?: string;
  onChange: (value: string) => void;
};

/** An amount box with the rupee sign in its left padding. Shared by the expense and gift panels. */
export function RupeeField({ id, label = "Amount", value, error, onChange }: Props) {
  return (
    <FieldFrame id={id} caps label={label} error={error}>
      <div className="relative">
        <input
          id={id}
          name={id}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          {...describe(id, error)}
          className={`${inputClass(!!error)} pl-8 tabular-nums`}
        />
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm ${
            error ? "text-error" : "text-ink-secondary"
          }`}
        >
          ₹
        </span>
      </div>
    </FieldFrame>
  );
}
