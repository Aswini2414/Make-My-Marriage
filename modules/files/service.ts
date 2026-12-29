import "server-only";
import { type ClientSession, Types } from "mongoose";
import { connectDb, inTransaction } from "@/lib/db";
import { storageCapBytes } from "@/lib/env";
import { ApiError } from "@/lib/errors";
import { toObjectId } from "@/lib/ids";
import {
  createDownloadUrl,
  createUploadUrl,
  deleteObject,
  DOWNLOAD_URL_TTL_SECONDS,
  headObject,
  UPLOAD_URL_TTL_SECONDS,
} from "@/lib/storage";
import { Wedding } from "@/modules/weddings/model";
import { buildKey, extensionFor } from "./keys";
import { FileRecord, type FileAttrs } from "./model";
import { ALLOWED_TYPES, MAX_FILE_BYTES, type UploadUrlInput } from "./schema";

// Upload, confirm, view and delete for stored files. Every query filters by weddingId, and a
// file in another wedding is NOT_FOUND, exactly like one that doesn't exist.

export type FileView = {
  id: string;
  purpose: string;
  contentType: string;
  sizeBytes: number;
  status: string;
  originalName: string | null;
};

export type FileDoc = FileAttrs & { _id: Types.ObjectId };

const view = (f: FileDoc): FileView => ({
  id: String(f._id),
  purpose: f.purpose,
  contentType: f.contentType,
  sizeBytes: f.sizeBytes,
  status: f.status,
  originalName: f.originalName ?? null,
});

async function findFile(weddingId: string, id: string): Promise<FileDoc> {
  await connectDb();
  const file = await FileRecord.findOne({
    _id: toObjectId(id),
    weddingId: toObjectId(weddingId),
  }).lean();
  if (!file) throw new ApiError("NOT_FOUND");
  return file as FileDoc;
}

/** Wedding storage already promised: ready bytes, plus pending files that may still arrive. */
export async function usedAndPending(wid: Types.ObjectId): Promise<number> {
  const [wedding, pending] = await Promise.all([
    Wedding.findById(wid).select("storageUsedBytes").lean(),
    FileRecord.aggregate<{ total: number }>([
      { $match: { weddingId: wid, status: "pending" } },
      { $group: { _id: null, total: { $sum: "$sizeBytes" } } },
    ]),
  ]);
  return (wedding?.storageUsedBytes ?? 0) + (pending[0]?.total ?? 0);
}

export async function createUpload(weddingId: string, userId: string, input: UploadUrlInput) {
  await connectDb();
  const wid = toObjectId(weddingId);
  if (
    !ALLOWED_TYPES[input.purpose].includes(input.contentType) ||
    !extensionFor(input.contentType)
  ) {
    throw new ApiError("FILE_TYPE_NOT_ALLOWED", "Upload a JPEG, PNG or WebP image.");
  }
  if (input.sizeBytes > MAX_FILE_BYTES) {
    throw new ApiError("FILE_TOO_LARGE", "That file is over 5 MB.");
  }
  const cap = storageCapBytes();
  if ((await usedAndPending(wid)) + input.sizeBytes > cap) throw new ApiError("STORAGE_FULL");
  const fileId = new Types.ObjectId();
  const objectKey = buildKey(wid, input.purpose, fileId, input.contentType);
  await FileRecord.create({
    _id: fileId,
    weddingId: wid,
    purpose: input.purpose,
    objectKey,
    contentType: input.contentType,
    sizeBytes: input.sizeBytes,
    status: "pending",
    uploadedBy: toObjectId(userId),
    ...(input.fileName ? { originalName: input.fileName } : {}),
  });
  try {
    // Count again now that this file is recorded. Requests that raced past the first check
    // all see each other here, so the cap can't be passed by a burst (at worst, several
    // requests near the cap are refused together and can be retried).
    if ((await usedAndPending(wid)) > cap) throw new ApiError("STORAGE_FULL");
    const { url, headers } = await createUploadUrl(objectKey, input.contentType);
    return {
      fileId: String(fileId),
      uploadUrl: url,
      headers,
      expiresInSeconds: UPLOAD_URL_TTL_SECONDS,
    };
  } catch (err) {
    await FileRecord.deleteOne({ _id: fileId, weddingId: wid });
    throw err;
  }
}

const baseType = (t: string) => t.split(";")[0]!.trim().toLowerCase();

/**
 * An upload that arrived wrong: the stray object is removed, but the pending record stays.
 * The signed link is still valid for a few minutes, so a retried or late PUT may write the
 * object again; the record keeps it findable, and the cleanup removes both after an hour.
 */
async function reject(file: FileDoc, objectExists: boolean): Promise<never> {
  if (objectExists) {
    try {
      await deleteObject(file.objectKey);
    } catch {
      // Storage refused. The cleanup retries it with the record.
    }
  }
  throw new ApiError("FILE_NOT_UPLOADED");
}

export async function confirmUpload(weddingId: string, id: string): Promise<FileView> {
  const file = await findFile(weddingId, id);
  if (file.status === "ready") return view(file);
  // A delete has started on this file: it can't become ready any more.
  if (file.deleteFailedAt) throw new ApiError("NOT_FOUND");
  const head = await headObject(file.objectKey);
  if (!head) return reject(file, false);
  if (
    head.size !== file.sizeBytes ||
    head.size > MAX_FILE_BYTES ||
    baseType(head.contentType) !== file.contentType
  ) {
    return reject(file, true);
  }
  const confirmedAt = new Date();
  // The status flip and the counter move together, and only the request that flips the
  // status adds the size, so a double confirm cannot count a file twice. A file that a
  // delete or the cleanup has already claimed (deleteFailedAt) can't be flipped.
  const flipped = await inTransaction(async (session) => {
    const done = await FileRecord.findOneAndUpdate(
      {
        _id: file._id,
        weddingId: file.weddingId,
        status: "pending",
        deleteFailedAt: { $exists: false },
      },
      { status: "ready", confirmedAt, sizeBytes: head.size },
      { returnDocument: "after", session },
    ).lean();
    if (done) {
      await Wedding.updateOne(
        { _id: file.weddingId },
        { $inc: { storageUsedBytes: head.size } },
        { session },
      );
    }
    return done as FileDoc | null;
  });
  if (flipped) return view(flipped);
  const now = await findFile(weddingId, id);
  if (now.status !== "ready") throw new ApiError("NOT_FOUND");
  return view(now);
}

export async function getDownloadUrl(weddingId: string, id: string) {
  await connectDb();
  const file = await FileRecord.findOne({
    _id: toObjectId(id),
    weddingId: toObjectId(weddingId),
    status: "ready",
    deleteFailedAt: { $exists: false },
  }).lean();
  if (!file) throw new ApiError("NOT_FOUND");
  return {
    url: await createDownloadUrl(file.objectKey),
    expiresInSeconds: DOWNLOAD_URL_TTL_SECONDS,
  };
}

/**
 * Claims a file for deletion: from now on it can't be confirmed, attached or downloaded, and the
 * cleanup will retry the delete if this one doesn't finish. Claiming first closes the race with a
 * confirm or an attach. `filter` narrows which file may be claimed. Returns the file as it was
 * at that moment, or null if there is no such file.
 */
export async function claimForDelete(
  weddingId: Types.ObjectId,
  id: Types.ObjectId,
  filter: Record<string, unknown> = {},
): Promise<FileDoc | null> {
  const file = await FileRecord.findOneAndUpdate(
    { ...filter, _id: id, weddingId },
    [{ $set: { deleteFailedAt: { $ifNull: ["$deleteFailedAt", "$$NOW"] } } }],
    { returnDocument: "after", updatePipeline: true },
  ).lean();
  return file as FileDoc | null;
}

/**
 * Gives a ready file of this purpose to its owner (an expense for a receipt, the website for a
 * cover photo), inside the owner's transaction. Returns false when the file can't be used:
 * missing, another wedding's, another purpose, unfinished, being deleted, or already taken.
 * Two requests for one file conflict on this write, so only one of them can win.
 */
export async function attachFile(
  weddingId: Types.ObjectId,
  fileId: Types.ObjectId,
  purpose: "receipt" | "cover",
  session: ClientSession,
): Promise<boolean> {
  const file = await FileRecord.findOneAndUpdate(
    {
      _id: fileId,
      weddingId,
      purpose,
      status: "ready",
      deleteFailedAt: { $exists: false },
      attachedAt: { $exists: false },
    },
    { attachedAt: new Date() },
    { session },
  ).lean();
  return !!file;
}

/** A receipt for an expense: `attachFile` for the purpose "receipt". */
export const attachReceipt = (
  weddingId: Types.ObjectId,
  fileId: Types.ObjectId,
  session: ClientSession,
) => attachFile(weddingId, fileId, "receipt", session);

/**
 * Marks the file its owner is letting go of, inside the owner's transaction, so the two commit
 * together. Even if nothing runs after that, the cleanup sees the mark and removes the file.
 */
export async function releaseFile(
  weddingId: Types.ObjectId,
  fileId: Types.ObjectId,
  session: ClientSession,
): Promise<void> {
  await FileRecord.updateOne(
    { _id: fileId, weddingId, deleteFailedAt: { $exists: false } },
    { deleteFailedAt: new Date() },
    { session },
  );
}

export const releaseReceipt = releaseFile;

/**
 * Removes the file its owner has just let go of (a receipt, or a replaced cover photo). Never
 * throws, so the owner's change stands even when storage fails: the file is left marked, and the
 * cleanup finishes it.
 */
export async function deleteReleasedFile(
  weddingId: Types.ObjectId,
  fileId: Types.ObjectId,
): Promise<void> {
  try {
    const file = await claimForDelete(weddingId, fileId);
    if (!file) return;
    await deleteObject(file.objectKey);
    await removeRecord(file);
  } catch {
    // Ids only: never a key or a setting.
    console.error(`[files] file ${fileId} of wedding ${weddingId} left for the cleanup`);
  }
}

export const deleteReceiptFile = deleteReleasedFile;

/**
 * A guest's photo file (the image or its thumbnail) that arrived right: marks it ready and
 * attached and adds its size to the wedding's counter, inside the caller's transaction. Returns
 * false when the file is no longer pending or is already marked for deletion, so a double confirm
 * or a delete that got there first never counts a file twice.
 */
export async function markPhotoFileReady(
  file: FileDoc,
  sizeBytes: number,
  session: ClientSession,
): Promise<boolean> {
  const now = new Date();
  const done = await FileRecord.findOneAndUpdate(
    {
      _id: file._id,
      weddingId: file.weddingId,
      status: "pending",
      deleteFailedAt: { $exists: false },
    },
    { status: "ready", confirmedAt: now, attachedAt: now, sizeBytes },
    { session },
  ).lean();
  if (!done) return false;
  await Wedding.updateOne(
    { _id: file.weddingId },
    { $inc: { storageUsedBytes: sizeBytes } },
    { session },
  );
  return true;
}

/**
 * Takes the record out and lowers the wedding's counter by the size of the record that was
 * actually deleted. If another request already removed it, nothing is lowered, so two deletes
 * of one file never count twice.
 */
export async function removeRecord(file: FileDoc): Promise<void> {
  await inTransaction(async (session) => {
    const gone = await FileRecord.findOneAndDelete(
      { _id: file._id, weddingId: file.weddingId },
      { session },
    ).lean();
    if (gone && gone.status === "ready") {
      await Wedding.updateOne(
        { _id: file.weddingId },
        [
          {
            $set: {
              storageUsedBytes: { $max: [0, { $subtract: ["$storageUsedBytes", gone.sizeBytes] }] },
            },
          },
        ],
        { session, updatePipeline: true },
      );
    }
  });
}

export async function deleteFile(weddingId: string, id: string): Promise<void> {
  await connectDb();
  const wid = toObjectId(weddingId);
  const fileId = toObjectId(id);
  const file = await claimForDelete(wid, fileId, { attachedAt: { $exists: false } });
  if (!file) {
    const held = await FileRecord.exists({ _id: fileId, weddingId: wid });
    throw new ApiError(held ? "FILE_IN_USE" : "NOT_FOUND");
  }
  // If storage fails, the claim stays on the record, and a retry or the cleanup finishes it.
  await deleteObject(file.objectKey);
  await removeRecord(file);
}
