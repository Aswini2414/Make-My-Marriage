import "server-only";
import type { Types } from "mongoose";
import { connectDb } from "@/lib/db";
import { deleteObject } from "@/lib/storage";
import { FileRecord, type FileAttrs } from "./model";
import { removeRecord } from "./service";
import { PENDING_MAX_AGE_MS } from "./schema";

/**
 * Deletes abandoned uploads: pending files older than 1 hour, and any file whose delete
 * started but didn't finish. The object goes first and the record only after that worked, so a failure
 * is retried next time. Safe to run often. Returns what happened, never any key.
 */
export async function cleanupStaleFiles(now = new Date()) {
  await connectDb();
  const cutoff = new Date(now.getTime() - PENDING_MAX_AGE_MS);
  const stale = await FileRecord.find({
    $or: [{ status: "pending", createdAt: { $lt: cutoff } }, { deleteFailedAt: { $exists: true } }],
  }).lean();
  let removed = 0;
  let failed = 0;
  for (const candidate of stale) {
    try {
      // Claim it first. A pending file that was confirmed a moment ago is no longer pending,
      // so it is skipped instead of being deleted from under its owner.
      const file =
        candidate.status === "pending" && !candidate.deleteFailedAt
          ? await claimPending(candidate._id, candidate.weddingId, cutoff)
          : candidate;
      if (!file) continue;
      await deleteObject(file.objectKey);
      await removeRecord(file);
      removed++;
    } catch {
      failed++;
    }
  }
  return { removed, failed };
}

async function claimPending(id: Types.ObjectId, weddingId: Types.ObjectId, cutoff: Date) {
  const file = await FileRecord.findOneAndUpdate(
    { _id: id, weddingId, status: "pending", createdAt: { $lt: cutoff } },
    { deleteFailedAt: new Date() },
    { returnDocument: "after" },
  ).lean();
  return file as (FileAttrs & { _id: Types.ObjectId }) | null;
}
