import "server-only";
import type { Types } from "mongoose";
import { connectDb, inTransaction } from "@/lib/db";
import { ApiError } from "@/lib/errors";
import { toObjectId } from "@/lib/ids";
import { createDownloadUrl } from "@/lib/storage";
import { Event } from "@/modules/events/model";
import { sweepMarkedFiles } from "@/modules/files/cleanup";
import { FileRecord } from "@/modules/files/model";
import { afterCursor, encodeCursor } from "./cursor";
import { deletePhotos } from "./dependents";
import { Photo } from "./model";

// What Admins and Managers do with the photos: list, hide, delete, bulk, and the list for the zip.
// Every function takes weddingId first (from the session) and filters by it; another wedding's
// photo is NOT_FOUND, exactly like a missing one.

export type PhotoView = {
  id: string;
  eventId: string | null;
  eventName: string | null;
  uploaderName: string | null;
  hidden: boolean;
  width: number;
  height: number;
  createdAt: string;
  thumbUrl: string | null;
  fullUrl: string | null;
};

type PhotoDoc = {
  _id: Types.ObjectId;
  eventId?: Types.ObjectId | null;
  fileId: Types.ObjectId;
  thumbFileId: Types.ObjectId;
  uploaderName?: string | null;
  hidden: boolean;
  width: number;
  height: number;
  createdAt: Date;
};

async function eventNames(wid: Types.ObjectId): Promise<Map<string, string>> {
  const events = await Event.find({ weddingId: wid }).select("name").lean();
  return new Map(events.map((e) => [String(e._id), e.name]));
}

/** The object keys of finished, unmarked files. A photo whose file is missing gets no link. */
async function keysOf(wid: Types.ObjectId, ids: Types.ObjectId[]): Promise<Map<string, string>> {
  const files = await FileRecord.find({
    _id: { $in: ids },
    weddingId: wid,
    status: "ready",
    deleteFailedAt: { $exists: false },
  })
    .select("objectKey")
    .lean();
  return new Map(files.map((f) => [String(f._id), f.objectKey]));
}

const link = (keys: Map<string, string>, id: Types.ObjectId) => {
  const key = keys.get(String(id));
  return key ? createDownloadUrl(key) : Promise.resolve(null);
};

async function toViews(wid: Types.ObjectId, photos: PhotoDoc[]): Promise<PhotoView[]> {
  const [names, keys] = await Promise.all([
    eventNames(wid),
    keysOf(
      wid,
      photos.flatMap((p) => [p.fileId, p.thumbFileId]),
    ),
  ]);
  return Promise.all(
    photos.map(async (p) => ({
      id: String(p._id),
      eventId: p.eventId ? String(p.eventId) : null,
      eventName: p.eventId ? (names.get(String(p.eventId)) ?? null) : null,
      uploaderName: p.uploaderName ?? null,
      hidden: p.hidden,
      width: p.width,
      height: p.height,
      createdAt: p.createdAt.toISOString(),
      thumbUrl: await link(keys, p.thumbFileId),
      fullUrl: await link(keys, p.fileId),
    })),
  );
}

function eventFilter(eventId: string | undefined): Record<string, unknown> {
  if (!eventId) return {};
  return eventId === "none" ? { eventId: null } : { eventId: toObjectId(eventId) };
}

export async function listPhotos(
  weddingId: string,
  q: { eventId?: string; hidden?: "true" | "false"; cursor?: string; limit: number },
): Promise<{ items: PhotoView[]; nextCursor: string | null }> {
  await connectDb();
  const wid = toObjectId(weddingId);
  const rows = await Photo.find({
    weddingId: wid,
    ...eventFilter(q.eventId),
    ...(q.hidden ? { hidden: q.hidden === "true" } : {}),
    ...afterCursor(q.cursor),
  })
    .sort({ createdAt: -1, _id: -1 })
    .limit(q.limit + 1)
    .lean();
  const page = rows.slice(0, q.limit) as PhotoDoc[];
  return {
    items: await toViews(wid, page),
    nextCursor: rows.length > q.limit ? encodeCursor(page[page.length - 1]!) : null,
  };
}

export async function setHidden(
  weddingId: string,
  id: string,
  hidden: boolean,
): Promise<PhotoView> {
  await connectDb();
  const wid = toObjectId(weddingId);
  const photo = await Photo.findOneAndUpdate(
    { _id: toObjectId(id), weddingId: wid },
    { hidden },
    { returnDocument: "after" },
  ).lean();
  if (!photo) throw new ApiError("NOT_FOUND");
  return (await toViews(wid, [photo as PhotoDoc]))[0]!;
}

export async function deletePhoto(weddingId: string, id: string): Promise<void> {
  await connectDb();
  const wid = toObjectId(weddingId);
  const removed = await inTransaction((session) =>
    deletePhotos(wid, { _id: toObjectId(id) }, session),
  );
  if (removed === 0) throw new ApiError("NOT_FOUND");
  await sweepMarkedFiles(wid);
}

/** A signed link that saves one photo under a good file name. */
export async function photoDownload(
  weddingId: string,
  id: string,
): Promise<{ url: string; fileName: string }> {
  await connectDb();
  const wid = toObjectId(weddingId);
  const photo = (await Photo.findOne({
    _id: toObjectId(id),
    weddingId: wid,
  }).lean()) as PhotoDoc | null;
  if (!photo) throw new ApiError("NOT_FOUND");
  const [names, keys] = await Promise.all([eventNames(wid), keysOf(wid, [photo.fileId])]);
  const key = keys.get(String(photo.fileId));
  if (!key) throw new ApiError("NOT_FOUND");
  const event = photo.eventId ? safeName(names.get(String(photo.eventId))) : "";
  const who = safeName(photo.uploaderName);
  const fileName = `${event || "whole-wedding"}-${String(photo._id).slice(-8)}${who ? `-${who}` : ""}.jpg`;
  return { url: await createDownloadUrl(key, undefined, fileName), fileName };
}

/** Hide, show or delete up to 200 photos. If any id is not this wedding's, nothing changes. */
export async function bulkPhotos(
  weddingId: string,
  action: "hide" | "show" | "delete",
  ids: string[],
): Promise<{ updated: number }> {
  await connectDb();
  const wid = toObjectId(weddingId);
  const unique = [...new Set(ids.map((i) => i.toLowerCase()))].map(toObjectId);
  const found = await Photo.countDocuments({ weddingId: wid, _id: { $in: unique } });
  if (found !== unique.length) throw new ApiError("NOT_FOUND");
  if (action === "delete") {
    const removed = await inTransaction((session) =>
      deletePhotos(wid, { _id: { $in: unique } }, session),
    );
    await sweepMarkedFiles(wid);
    return { updated: removed };
  }
  const res = await Photo.updateMany(
    { weddingId: wid, _id: { $in: unique } },
    { hidden: action === "hide" },
  );
  return { updated: res.matchedCount };
}

// ---- The list for the zip ----

export type ExportItem = {
  id: string;
  eventId: string | null;
  eventName: string | null;
  uploaderName: string | null;
  hidden: boolean;
  createdAt: string;
  fileName: string;
  url: string | null;
};

/** Letters and digits only, joined by dashes: safe as a file or folder name in a zip. */
function safeName(text: string | null | undefined): string {
  return (text ?? "")
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .toLowerCase();
}

/** Every photo, hidden ones too, 100 to a page, with a signed link to the full image. */
export async function exportList(
  weddingId: string,
  q: { eventId?: string; cursor?: string },
  pageSize = 100,
): Promise<{ items: ExportItem[]; nextCursor: string | null }> {
  await connectDb();
  const wid = toObjectId(weddingId);
  const rows = await Photo.find({
    weddingId: wid,
    ...eventFilter(q.eventId),
    ...afterCursor(q.cursor),
  })
    .sort({ createdAt: -1, _id: -1 })
    .limit(pageSize + 1)
    .lean();
  const page = rows.slice(0, pageSize) as PhotoDoc[];
  const [names, keys] = await Promise.all([
    eventNames(wid),
    keysOf(
      wid,
      page.map((p) => p.fileId),
    ),
  ]);
  const items = await Promise.all(
    page.map(async (p) => {
      const eventName = p.eventId ? (names.get(String(p.eventId)) ?? null) : null;
      const who = safeName(p.uploaderName);
      return {
        id: String(p._id),
        eventId: p.eventId ? String(p.eventId) : null,
        eventName,
        uploaderName: p.uploaderName ?? null,
        hidden: p.hidden,
        createdAt: p.createdAt.toISOString(),
        // A short code from the id keeps names unique within the folder.
        fileName: `${safeName(eventName) || "whole-wedding"}/${String(p._id).slice(-8)}${who ? `-${who}` : ""}.jpg`,
        url: await link(keys, p.fileId),
      };
    }),
  );
  return {
    items,
    nextCursor: rows.length > pageSize ? encodeCursor(page[page.length - 1]!) : null,
  };
}
