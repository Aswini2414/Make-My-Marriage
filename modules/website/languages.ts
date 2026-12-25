// The regional languages a couple can add a second line of names in. One table, read by the
// settings picker, the font loader and the public renderer; no language is named anywhere else.
// No server-only imports: the browser and the server both use this file.

export const LANGUAGE_CODES = [
  "te",
  "ta",
  "kn",
  "ml",
  "hi",
  "mr",
  "gu",
  "bn",
  "or",
  "pa",
  "as",
  "sa",
  "ur",
] as const;
export type LanguageCode = (typeof LANGUAGE_CODES)[number];

/** The font files in assets/fonts/noto (several languages share a script, so share a file). */
export type FontKey =
  | "telugu"
  | "tamil"
  | "kannada"
  | "malayalam"
  | "devanagari"
  | "gujarati"
  | "bengali"
  | "oriya"
  | "gurmukhi"
  | "naskh";

export type Language = {
  code: LanguageCode;
  english: string;
  native: string;
  /** The Unicode script the names are written in. */
  script: RegExp;
  /** The Google Noto family drawn for this language. */
  family: string;
  fontKey: FontKey;
  dir: "ltr" | "rtl";
  /** What the names field shows as its placeholder. */
  example: string;
};

const row = (
  code: LanguageCode,
  english: string,
  native: string,
  script: string,
  family: string,
  fontKey: FontKey,
  example: string,
  dir: "ltr" | "rtl" = "ltr",
): Language => ({
  code,
  english,
  native,
  script: new RegExp(`\\p{Script=${script}}`, "u"),
  family,
  fontKey,
  dir,
  example,
});

export const LANGUAGES: readonly Language[] = [
  row("te", "Telugu", "తెలుగు", "Telugu", "Noto Sans Telugu", "telugu", "రాధ & కృష్ణ"),
  row("ta", "Tamil", "தமிழ்", "Tamil", "Noto Sans Tamil", "tamil", "ராதா & கிருஷ்ணா"),
  row("kn", "Kannada", "ಕನ್ನಡ", "Kannada", "Noto Sans Kannada", "kannada", "ರಾಧಾ & ಕೃಷ್ಣ"),
  row("ml", "Malayalam", "മലയാളം", "Malayalam", "Noto Sans Malayalam", "malayalam", "രാധ & കൃഷ്ണൻ"),
  row("hi", "Hindi", "हिन्दी", "Devanagari", "Noto Sans Devanagari", "devanagari", "राधा & कृष्ण"),
  row("mr", "Marathi", "मराठी", "Devanagari", "Noto Sans Devanagari", "devanagari", "राधा & कृष्ण"),
  row("gu", "Gujarati", "ગુજરાતી", "Gujarati", "Noto Sans Gujarati", "gujarati", "રાધા & કૃષ્ણ"),
  row("bn", "Bengali", "বাংলা", "Bengali", "Noto Sans Bengali", "bengali", "রাধা & কৃষ্ণ"),
  row("or", "Odia", "ଓଡ଼ିଆ", "Oriya", "Noto Sans Oriya", "oriya", "ରାଧା & କୃଷ୍ଣ"),
  row("pa", "Punjabi", "ਪੰਜਾਬੀ", "Gurmukhi", "Noto Sans Gurmukhi", "gurmukhi", "ਰਾਧਾ & ਕ੍ਰਿਸ਼ਨ"),
  row("as", "Assamese", "অসমীয়া", "Bengali", "Noto Sans Bengali", "bengali", "ৰাধা & কৃষ্ণ"),
  row(
    "sa",
    "Sanskrit",
    "संस्कृतम्",
    "Devanagari",
    "Noto Sans Devanagari",
    "devanagari",
    "राधा & कृष्णः",
  ),
  row("ur", "Urdu", "اردو", "Arabic", "Noto Naskh Arabic", "naskh", "رادھا & کرشن", "rtl"),
];

const byCode = new Map<string, Language>(LANGUAGES.map((l) => [l.code, l]));

/**
 * The language for a code, or null for none. An unknown code is a bug: it throws in development
 * and tests; in production the page must not break, so it logs the code and draws no second line.
 */
export function languageFor(code: unknown): Language | null {
  if (code === null || code === undefined || code === "") return null;
  const found = typeof code === "string" ? byCode.get(code) : undefined;
  if (found) return found;
  if (process.env.NODE_ENV !== "production") throw new Error(`Unknown language "${String(code)}"`);
  console.error(`Unknown language "${String(code)}", drawing no second line`);
  return null;
}

/** A stored value as a code: an unknown one reads as none (and is logged once, never thrown). */
export function storedLanguage(value: unknown): LanguageCode | null {
  if (typeof value === "string" && byCode.has(value)) return value as LanguageCode;
  if (value && !warned.has(String(value))) {
    warned.add(String(value));
    console.warn(`Unexpected stored language "${String(value)}", reading it as none`);
  }
  return null;
}
const warned = new Set<string>();

// Digits, spaces and the "&" and "-" between names belong to every script.
const NEUTRAL = /[\s\p{N}\p{P}\p{S}\p{M}]/u;

/** True when the text has at least one letter of the language's script. */
export function containsScript(text: string, language: Language | null): boolean {
  return !!language && language.script.test(text);
}

/**
 * True when most of the letters are in the language's script. Digits, spaces, "&" and "-" are
 * ignored; a text with no letters passes. Used to warn, never to block.
 */
export function mostlyScript(text: string, language: Language): boolean {
  const all = [...text].filter((ch) => !NEUTRAL.test(ch));
  if (all.length === 0) return true;
  const inScript = all.filter((ch) => language.script.test(ch)).length;
  return inScript / all.length >= 0.5;
}
