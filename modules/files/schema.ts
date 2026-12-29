import { z } from "zod";

// Zod schemas and limits for the files routes. See "files" in docs/database-design.md.
// No server-only imports: the dev page may use the limits.

export const PURPOSES = ["receipt", "cover", "photo", "photo-thumb"] as const;
export type Purpose = (typeof PURPOSES)[number];

/**
 * What each purpose may upload through `/api/files/upload-url`. A guest's photo and its thumbnail
 * are never uploaded by a member: they only come from the public upload routes (modules/photos).
 */
export const ALLOWED_TYPES: Record<Purpose, readonly string[]> = {
  receipt: ["image/jpeg", "image/png", "image/webp"],
  // The wedding website's cover photo. The browser shrinks it; the server keeps the 5 MB cap.
  cover: ["image/jpeg", "image/png", "image/webp"],
  photo: [],
  "photo-thumb": [],
};

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_FILE_NAME = 120;
export const PENDING_MAX_AGE_MS = 60 * 60 * 1000;
/** A confirmed receipt or cover photo nothing has taken after this long is removed by the cleanup. */
export const UNATTACHED_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * A name for display only: no control characters, no folder parts, trimmed, at most 120
 * characters. It never reaches an object key.
 */
export function cleanFileName(raw: string): string {
  const base =
    raw
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .split(/[\\/]/)
      .pop() ?? "";
  return base.trim().slice(0, MAX_FILE_NAME).trim();
}

export const uploadUrlSchema = z.object({
  purpose: z.enum(PURPOSES, "Choose what the file is for."),
  contentType: z.string().trim().min(1, "Choose a file.").max(100),
  sizeBytes: z
    .number("Enter the file size.")
    .int("Enter the file size.")
    .min(1, "That file is empty."),
  fileName: z.string().max(1000).transform(cleanFileName).optional(),
});
export type UploadUrlInput = z.infer<typeof uploadUrlSchema>;
