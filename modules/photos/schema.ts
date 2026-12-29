import { z } from "zod";
import { cleanText, hasHtml, hasWebAddress, textLength } from "@/modules/website/wording";

// Zod schemas and limits for the photo routes. See "QR codes and photos" in docs/api-design.md.
// No server-only imports.

export const MAX_PHOTOS_PER_UPLOAD = 50;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_THUMB_BYTES = 150 * 1024;
export const UPLOADER_NAME_LIMIT = 60;
export const BULK_MAX = 200;
export const PHOTO_PAGE_DEFAULT = 50;
export const PHOTO_PAGE_MAX = 100;
export const EXPORT_PAGE = 100;
export const GALLERY_PAGE_DEFAULT = 24;
export const GALLERY_PAGE_MAX = 48;

const objectId = (message: string) =>
  z.string({ error: message }).regex(/^[0-9a-f]{24}$/i, message);

/** The guest's name: plain text only. Empty means no name. HTML or a web address is refused. */
export const uploaderNameField = z
  .string({ error: "Use plain text." })
  .transform(cleanText)
  .pipe(
    z
      .string()
      .refine(
        (v) => textLength(v) <= UPLOADER_NAME_LIMIT,
        `Use at most ${UPLOADER_NAME_LIMIT} characters.`,
      )
      .refine((v) => !hasHtml(v), "Use plain text: no HTML.")
      .refine((v) => !hasWebAddress(v), "Use plain text: no web addresses."),
  );

export const signSchema = z.object({
  count: z
    .number({ error: `Choose 1 to ${MAX_PHOTOS_PER_UPLOAD} photos.` })
    .int(`Choose 1 to ${MAX_PHOTOS_PER_UPLOAD} photos.`)
    .min(1, `Choose 1 to ${MAX_PHOTOS_PER_UPLOAD} photos.`)
    .max(MAX_PHOTOS_PER_UPLOAD, `Choose 1 to ${MAX_PHOTOS_PER_UPLOAD} photos.`),
  eventId: objectId("Choose one of the listed events.").optional(),
});
export type SignInput = z.infer<typeof signSchema>;

const dimension = z
  .number({ error: "Send the photo's size in pixels." })
  .int("Send the photo's size in pixels.")
  .min(1, "Send the photo's size in pixels.")
  .max(10000, "Send the photo's size in pixels.");

export const confirmSchema = z.object({
  uploaderName: uploaderNameField.optional(),
  photos: z
    .array(
      z.object({
        ticket: z.string({ error: "Send the ticket." }).min(1).max(1000),
        width: dimension,
        height: dimension,
      }),
      { error: "Send the photos to confirm." },
    )
    .min(1, "Send the photos to confirm.")
    .max(MAX_PHOTOS_PER_UPLOAD, `Send at most ${MAX_PHOTOS_PER_UPLOAD} photos.`),
});
export type ConfirmInput = z.infer<typeof confirmSchema>;

export const qrCodePatchSchema = z.object({
  uploadsOpen: z.boolean({ error: "Choose on or off." }),
});

const cursor = z.string().min(1).max(200).optional();
const limitOf = (def: number, max: number) =>
  z
    .string()
    .regex(/^\d{1,3}$/, `Use a number from 1 to ${max}.`)
    .transform(Number)
    .pipe(
      z
        .number()
        .min(1, `Use a number from 1 to ${max}.`)
        .max(max, `Use a number from 1 to ${max}.`),
    )
    .optional()
    .transform((v) => v ?? def);

export const listPhotosSchema = z.object({
  eventId: z.union([z.literal("none"), objectId("Choose an event.")]).optional(),
  hidden: z.enum(["true", "false"], "Use true or false.").optional(),
  cursor,
  limit: limitOf(PHOTO_PAGE_DEFAULT, PHOTO_PAGE_MAX),
});

export const exportListSchema = z.object({
  eventId: z.union([z.literal("none"), objectId("Choose an event.")]).optional(),
  cursor,
});

export const galleryQuerySchema = z.object({
  eventId: objectId("Choose an event.").optional(),
  cursor,
  limit: limitOf(GALLERY_PAGE_DEFAULT, GALLERY_PAGE_MAX),
});

export const photoPatchSchema = z.object({
  hidden: z.boolean({ error: "Choose hidden or shown." }),
});

export const bulkSchema = z.object({
  action: z.enum(["hide", "show", "delete"], "Choose hide, show or delete."),
  ids: z
    .array(objectId("Send photo ids."), { error: "Send the photos to change." })
    .min(1, "Choose at least one photo.")
    .max(BULK_MAX, `Choose at most ${BULK_MAX} photos at a time.`),
});

/** A public image key: 24 URL-safe characters. */
export const PUBLIC_KEY = /^[A-Za-z0-9_-]{24}$/;
/** A QR token: 43 URL-safe characters (32 random bytes). */
export const QR_TOKEN = /^[A-Za-z0-9_-]{43}$/;
