import "server-only";
import type { ClientSession, Types } from "mongoose";
import { FileRecord } from "@/modules/files/model";
import { Photo } from "./model";

// Removing photos, for every path that does it (one photo, a bulk delete, a deleted event).
// The photo documents go and both of each photo's files are marked `deleteFailedAt` in the SAME
// transaction. From then on the files can't be confirmed, attached or downloaded, and the storage
// cleanup (cleanupStaleFiles, or sweepMarkedFiles right after the delete) removes the objects and
// lowers the wedding's storage counter. Nothing here touches storage itself.

const CHUNK = 1000;

function chunks<T>(items: T[]): T[][] {
  const out: T[][] = [];
  for (let at = 0; at < items.length; at += CHUNK) out.push(items.slice(at, at + CHUNK));
  return out;
}

/** An event's photos: delete them and mark their files. */
export async function deleteEventPhotos(
  weddingId: Types.ObjectId,
  filter: Record<string, unknown>,
  session: ClientSession,
): Promise<void> {
  await deletePhotos(weddingId, filter, session);
}

/** Deletes the wedding's photos that match `filter` and marks their files. Returns how many. */
export async function deletePhotos(
  weddingId: Types.ObjectId,
  filter: Record<string, unknown>,
  session: ClientSession,
): Promise<number> {
  const photos = await Photo.find({ ...filter, weddingId })
    .select("fileId thumbFileId")
    .session(session)
    .lean();
  if (photos.length === 0) return 0;
  const now = new Date();
  for (const ids of chunks(photos.flatMap((p) => [p.fileId, p.thumbFileId]))) {
    await FileRecord.updateMany(
      { _id: { $in: ids }, weddingId, deleteFailedAt: { $exists: false } },
      { deleteFailedAt: now },
      { session },
    );
  }
  for (const ids of chunks(photos.map((p) => p._id))) {
    await Photo.deleteMany({ _id: { $in: ids }, weddingId }, { session });
  }
  return photos.length;
}
