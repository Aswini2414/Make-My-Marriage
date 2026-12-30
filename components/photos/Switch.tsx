"use client";

/** An on/off switch: the same look as the website page's toggles, a little smaller. */
export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  /** The accessible name, such as "Uploads on". */
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`flex h-6 w-10 shrink-0 items-center rounded-full border border-border p-0.5 transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
        checked ? "justify-end bg-plum" : "justify-start bg-lilac"
      }`}
    >
      <span className={`size-4 rounded-full ${checked ? "bg-ivory" : "bg-mauve"}`} />
    </button>
  );
}
