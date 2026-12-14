import { SearchIcon } from "@/components/icons";

type Props = {
  label: string;
  placeholder: string;
  /** The box's own text, which updates as you type. */
  value: string;
  onChange: (value: string) => void;
  /** Fully rounded, for filter rows made of pills. */
  pill?: boolean;
};

/** The 48px search field of the Money filter rows. */
export function SearchBox({ label, placeholder, value, onChange, pill }: Props) {
  return (
    <div className="relative col-span-2 min-w-0 lg:flex-1">
      <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-ink-secondary" />
      <input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        autoComplete="off"
        maxLength={100}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`h-12 w-full ${pill ? "rounded-full pl-11" : "rounded-input pl-10"} border border-border bg-surface pr-3 text-sm text-ink transition-colors placeholder:text-ink-secondary/70 focus:border-plum focus:ring-[3px] focus:ring-plum/12 focus:outline-none`}
      />
    </div>
  );
}
