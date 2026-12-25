import { z } from "zod";
import { slug, THEMES } from "@/modules/weddings/schema";
import { COVER_FITS } from "./cover";
import { LANGUAGE_CODES } from "./languages";
import { SYMBOLS } from "./symbols";
import { WORDING_MAX, wordingField } from "./wording";
import { youtubeLinkField } from "./youtube";

// Zod schemas for the website routes. See "Wedding website" in docs/api-design.md. No
// server-only imports.

export { slug as websiteSlug } from "@/modules/weddings/schema";

const FILE_MESSAGE = "Choose a photo you have just uploaded.";
const fileId = z.string({ error: FILE_MESSAGE }).regex(/^[0-9a-f]{24}$/i, FILE_MESSAGE);

/**
 * Theme, gallery toggle and the optional wording: any of them. An empty text clears a wording
 * field; a null language clears the language and the names with it.
 */
export const updateWebsiteSchema = z
  .object({
    theme: z.enum(THEMES, "Choose one of the themes."),
    galleryEnabled: z.boolean(),
    blessingLine: wordingField(WORDING_MAX.blessingLine),
    hostsLine: wordingField(WORDING_MAX.hostsLine),
    secondaryLanguage: z.enum(LANGUAGE_CODES, "Choose one of the languages.").nullable(),
    secondaryNames: wordingField(WORDING_MAX.secondaryNames),
    symbol: z.enum(SYMBOLS, "Choose one of the symbols.").nullable(),
    showCountdown: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Send at least one field to change.");

export const changeSlugSchema = z.object({ slug });

export const coverSchema = z.object({ fileId });

const round2 = (n: number) => Math.round(n * 100) / 100;
const framing = (min: number, max: number, message: string) =>
  z.number({ error: message }).min(min, message).max(max, message).transform(round2);

/** How the cover is shown: which file it is for, the focus point (0 to 100), the zoom and fill or fit. */
export const coverFramingSchema = z.object({
  fileId,
  coverFocusX: framing(0, 100, "Use a number from 0 to 100."),
  coverFocusY: framing(0, 100, "Use a number from 0 to 100."),
  coverZoom: framing(1, 3, "Use a number from 1 to 3."),
  // Optional: an older client that sends only the three numbers still saves, and the stored mode stays.
  coverFit: z.enum(COVER_FITS, "Choose Fill the frame or Fit the whole photo.").optional(),
});

// An empty string clears the link, like null.
export const liveLinkSchema = z.object({
  // Not a union: that would hide the link's own message behind "Invalid input".
  url: z
    .unknown()
    .transform((v) => (typeof v === "string" && v.trim() === "" ? null : v))
    .pipe(z.custom<unknown>(() => true))
    .transform((v, ctx) => {
      if (v === null) return null;
      const parsed = youtubeLinkField.safeParse(v);
      if (parsed.success) return parsed.data;
      ctx.addIssue({ code: "custom", message: parsed.error.issues[0]!.message });
      return z.NEVER;
    }),
});

export const eventIdParam = z.string().regex(/^[0-9a-f]{24}$/i);

export type CoverFramingInput = z.infer<typeof coverFramingSchema>;
export type UpdateWebsiteInput = z.infer<typeof updateWebsiteSchema>;
