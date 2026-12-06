// Small text helpers for search boxes and filters. No server-only imports: the browser uses them.

// Line breaks and other control characters. Built from a string, as the same set is in
// modules/auth/schema.ts, so the line separators U+2028 and U+2029 stay written out as escapes.
const BREAKS = new RegExp("[\\u0000-\\u001f\\u007f-\\u009f\\u2028\\u2029]+", "g");
// U+FFFE, U+FFFF and half of an emoji. With the "u" flag the surrogate range matches only a half
// on its own, never a whole emoji.
const HALVES = new RegExp("[\\ud800-\\udfff\\ufffe\\uffff]", "gu");

/**
 * Search text from an address bar, made safe to use: cut to `max` characters, control characters
 * turned into spaces, and any half emoji (which cutting can leave behind) removed. A pasted tab
 * or a long emoji string then searches instead of breaking the page.
 */
export function cleanSearchText(text: string, max: number): string {
  return text.slice(0, max).replace(BREAKS, " ").replace(HALVES, "");
}

/** The database cannot search for a pattern that holds a null byte. The only thing a filter refuses. */
export const hasNoNullByte = (value: string) => !value.includes("\u0000");
