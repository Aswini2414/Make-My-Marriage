// Studio's monogram: the first letter of each name. No server-only imports.

const graphemes =
  typeof Intl !== "undefined" && "Segmenter" in Intl
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;

/** The first letter of a name as a whole character (a Telugu letter keeps its vowel sign). */
function initial(name: string): string | null {
  const text = name.trim();
  const letter = text.match(/\p{L}/u);
  if (!letter || letter.index === undefined) return null;
  const rest = text.slice(letter.index);
  const first = graphemes ? [...graphemes.segment(rest)][0]?.segment : [...rest][0];
  return first ? first.toLocaleUpperCase() : null;
}

/** "R" and "K" for Radha and Krishna; null when either name has no letter (no monogram then). */
export function monogramOf(bride: string, groom: string): [string, string] | null {
  const a = initial(bride);
  const b = initial(groom);
  return a && b ? [a, b] : null;
}
