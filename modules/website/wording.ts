import { z } from "zod";

// The optional wording on the public site (blessing line, hosts line, names in another language).
// Plain text only, the same rules on the server and in the browser. No server-only imports.

export const WORDING_MAX = { blessingLine: 80, hostsLine: 80, secondaryNames: 60 } as const;

// Control characters and the bidirectional override and isolate marks (they can reorder or hide
// text): U+0000 to U+001F, U+007F to U+009F, U+061C, U+200E, U+200F, U+202A to U+202E, U+2066 to
// U+2069. Tabs and line breaks become a space first.
const INVISIBLE = /[\u0000-\u001F\u007F-\u009F\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

/** Trimmed, with controls removed and whitespace collapsed to single spaces. */
export function cleanText(value: string): string {
  return value
    .replace(/[\t\n\r\f\v]+/g, " ")
    .replace(INVISIBLE, "")
    .replace(/\s+/g, " ")
    .trim();
}

const HTML = /[<>]/;
// "://", "www.", or a dot followed by a path: a web address whatever the capitals.
const WEB_ADDRESS = /:\/\/|\bwww\.|\.[a-z]{2,}\//i;
// A bare name with a common ending ("shaadi.com"). Case-sensitive on the ending and at least three
// characters before the dot, so "Mr.Me" or "Dr.Co" in a hosts line is not taken for an address.
const BARE_DOMAIN =
  /\b[A-Za-z0-9-]{3,}\.(?:com|net|org|in|co|io|app|me|info|xyz|dev|page|link|site|online)\b/;

export const hasHtml = (text: string) => HTML.test(text);
export const hasWebAddress = (text: string) => WEB_ADDRESS.test(text) || BARE_DOMAIN.test(text);

/** Length in characters people see (code points), not UTF-16 units. */
export const textLength = (text: string) => [...text].length;

/** One wording field: cleaned first, then checked. An empty text is allowed (it clears the field). */
export const wordingField = (max: number) =>
  z
    .string({ error: "Use plain text." })
    .transform(cleanText)
    .pipe(
      z
        .string()
        .refine((v) => textLength(v) <= max, `Use at most ${max} characters.`)
        .refine((v) => !hasHtml(v), "Use plain text: no HTML.")
        .refine((v) => !hasWebAddress(v), "Use plain text: no web addresses."),
    );
