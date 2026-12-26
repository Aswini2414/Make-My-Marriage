import type { EventKind } from "./themes";

// Which icon an event card shows: the event's own name, matched against these words (lower case,
// common spellings, a few regional ones). Anything else gets the neutral icon. No server-only
// imports.

const KEYWORDS: Record<Exclude<EventKind, "default">, readonly string[]> = {
  haldi: [
    "haldi",
    "halad",
    "turmeric",
    "pasupu",
    "manjal",
    "arishina",
    "mangala snanam",
    "mangal snan",
  ],
  mehendi: ["mehendi", "mehndi", "menhdi", "henna", "gorintaku", "mylanchi", "mehandi"],
  sangeet: [
    "sangeet",
    "sangit",
    "sangith",
    "sangeeth",
    "dandiya",
    "garba",
    "music",
    "cocktail night",
  ],
  wedding: [
    "wedding",
    "muhurtham",
    "muhurat",
    "muhurta",
    "vivah",
    "vivaha",
    "kalyanam",
    "kalyana",
    "shaadi",
    "shadi",
    "pellikuthuru",
    "pellikoduku",
    "pelli",
    "marriage",
    "nikah",
    "saptapadi",
    "phere",
    "thali",
    "mangalyam",
  ],
  reception: ["reception", "dinner", "party", "cocktail", "celebration", "bhoj", "vindhu"],
  church: ["church", "mass", "vigil", "chapel", "benediction"],
};

// Checked in this order: the specific ceremonies first, so "Sangeet party" is a sangeet, then church
// and reception, so "Wedding reception" is a reception and "Church wedding" is a church.
const ORDER = ["haldi", "mehendi", "sangeet", "church", "reception", "wedding"] as const;
// Words too general to beat the others ("Haldi ceremony" is a haldi): a church only as a last resort.
const WEAK_CHURCH = ["ceremony", "blessing", "service"];

const escapeRe = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// A whole word (or words) with an optional plural s: "Massage" is not "mass".
const matcher = (words: readonly string[]) =>
  new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.map(escapeRe).join("|")})s?(?![\\p{L}\\p{N}])`, "u");

const MATCHERS = ORDER.map((kind) => [kind, matcher(KEYWORDS[kind])] as const);
const WEAK = matcher(WEAK_CHURCH);

/** The icon for an event name; `default` when nothing matches. Case does not matter. */
export function eventIconKey(name: string): EventKind {
  const text = name.toLowerCase();
  for (const [kind, re] of MATCHERS) {
    if (re.test(text)) return kind;
  }
  if (WEAK.test(text)) return "church";
  return "default";
}
