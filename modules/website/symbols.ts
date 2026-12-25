// The small symbol above the names on the public site. The theme says which one it starts with;
// the couple can pick another or none. No server-only imports.

export const SYMBOLS = [
  "none",
  "kalash",
  "lotus",
  "om",
  "ganesha",
  "cross",
  "rings",
  "dove",
  "leaf",
] as const;
export type Symbol_ = (typeof SYMBOLS)[number];

export const SYMBOL_LABELS: Record<Symbol_, string> = {
  none: "None",
  kalash: "Kalash",
  lotus: "Lotus",
  om: "Om",
  ganesha: "Ganesha",
  cross: "Cross",
  rings: "Rings",
  dove: "Dove",
  leaf: "Leaf",
};

/** A stored value as a symbol, or null (the theme's own) when missing or unknown. */
export const storedSymbol = (value: unknown): Symbol_ | null =>
  typeof value === "string" && (SYMBOLS as readonly string[]).includes(value)
    ? (value as Symbol_)
    : null;

/**
 * What to draw: the couple's choice, else the theme's own, and never one the theme excludes
 * (a Ganesha kept from another theme is not drawn on Grace). `none` draws nothing.
 */
export function resolveSymbol(
  chosen: Symbol_ | null,
  theme: { defaultSymbol: Symbol_; excludedSymbols: readonly Symbol_[] },
): Exclude<Symbol_, "none"> | null {
  const pick = chosen ?? theme.defaultSymbol;
  const allowed = theme.excludedSymbols.includes(pick) ? theme.defaultSymbol : pick;
  return allowed === "none" ? null : allowed;
}

/** The symbols the picker offers for a theme. */
export const symbolsFor = (theme: { excludedSymbols: readonly Symbol_[] }) =>
  SYMBOLS.filter((s) => !theme.excludedSymbols.includes(s));
