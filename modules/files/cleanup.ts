import "server-only";
import type { Types } from "mongoose";
import { connectDb } from "@/lib/db";
import { deleteObject } from "@/lib/storage";
import { FileRecord } from "./model";
import { claimForDelete, removeRecord } from "./service";
import { PENDING_MAX_AGE_MS, type Purpose, UNATTACHED_MAX_AGE_MS } from "./schema";

/**
 * Deletes abandoned uploads: pending files older than 1 hour, confirmed receipts that no expense
 * took within 24 hours, and any file whose delete started but didn't finish. Each file is claimed
 * first, so one confirmed or attached a moment earlier is left alone. The object goes first and
 * the record only after that worked, so a failure is retried next time. Safe to run often.
 * Returns what happened, never any key.
 */
export async function cleanupStaleFiles(now = new Date()) {
  await connectDb();
  const pending = {
    status: "pending" as const,
    createdAt: { $lt: new Date(now.getTime() - PENDING_MAX_AGE_MS) },
  };
  const unattached = {
    status: "ready" as const,
    purpose: { $in: ["receipt", "cover"] as Purpose[] },
    attachedAt: { $exists: false },
    confirmedAt: { $lt: new Date(now.getTime() - UNATTACHED_MAX_AGE_MS) },
  };
  const stale = await FileRecord.find({
    $or: [pending, unattached, { deleteFailedAt: { $exists: true } }],
  }).lean();
  let removed = 0;
  let failed = 0;
  for (const candidate of stale) {
    try {
      const file = candidate.deleteFailedAt
        ? candidate
        : await claimForDelete(
            candidate.weddingId,
            candidate._id,
            candidate.status === "pending" ? pending : unattached,
          );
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

/**
 * Removes, right now, the files of one wedding that an owner has already let go of (a deleted
 * photo's image and thumbnail are marked `deleteFailedAt` in the transaction that deletes the
 * photo). With `onlyIds`, only those files (a request cleans up after itself, nothing more). The same steps as `cleanupStaleFiles`, so a failure is simply left for the next cleanup.
 * Never throws: the delete that called it has already succeeded. At most `limit` files.
 */
export async function sweepMarkedFiles(
  weddingId: Types.ObjectId,
  limit = 1000,
  onlyIds?: Types.ObjectId[],
) {
  try {
    await connectDb();
    const marked = await FileRecord.find({
      weddingId,
      deleteFailedAt: { $exists: true },
      ...(onlyIds ? { _id: { $in: onlyIds } } : {}),
    })
      .limit(limit)
      .lean();
    for (const file of marked) {
      try {
        await deleteObject(file.objectKey);
        await removeRecord(file);
      } catch {
        // Left marked; the cleanup retries it.
      }
    }
  } catch {
    console.error(`[files] sweep of wedding ${weddingId} left for the cleanup`);
  }
}
