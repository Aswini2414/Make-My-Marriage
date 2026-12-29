import "server-only";
import type { Types } from "mongoose";
import { objectKey } from "@/lib/env";
import type { Purpose } from "./schema";

// The only place that builds a file's object key. The key is
// <prefix>/weddings/<weddingId>/<area>/<fileId>.<ext>, from ids the server made and an
// extension picked from the validated content type. The user's file name never gets here.

export const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const AREAS: Record<Purpose, string> = {
  receipt: "receipts",
  cover: "cover",
  photo: "photos",
  "photo-thumb": "photos",
};

export function extensionFor(contentType: string): string | undefined {
  return Object.hasOwn(EXTENSIONS, contentType) ? EXTENSIONS[contentType] : undefined;
}

export function buildKey(
  weddingId: Types.ObjectId | string,
  purpose: Purpose,
  fileId: Types.ObjectId | string,
  contentType: string,
): string {
  const ext = extensionFor(contentType);
  if (!ext) throw new Error("No extension for this content type.");
  return objectKey(String(weddingId), AREAS[purpose], String(fileId), ext);
}
