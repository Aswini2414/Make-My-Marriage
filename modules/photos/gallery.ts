import "server-only";
import { connectDb } from "@/lib/db";
import { toObjectId } from "@/lib/ids";
import { createDownloadUrl } from "@/lib/storage";
import { Event } from "@/modules/events/model";
import { FileRecord } from "@/modules/files/model";
import { Wedding } from "@/modules/weddings/model";
import { notFoundError, publishedWedding } from "@/modules/website/public";
import { afterCursor, encodeCursor } from "./cursor";
import { Photo } from "./model";
import { PUBLIC_KEY } from "./schema";

// What a visitor can see of the photos: only through a published website whose gallery is on,
// never a hidden photo, and every failure is the same "not available" answer as an unknown
// website. Nothing here returns a wedding id, a file id or a storage key.

// Short, because a signed link can't be taken back: a photo hidden now stays reachable for at
// most this long by someone who already has its link. The browser follows the redirect at once.
export const GALLERY_IMAGE_TTL_SECONDS = 60;

export type GalleryPhoto = {
  publicKey: string;
  eventId: string | null;
  eventName: string | null;
  uploaderName?: string;
  width: number;
  height: number;
  thumbUrl: string;
  fullUrl: string;
};

export async function getGallery(
  rawSlug: string,
  q: { eventId?: string; cursor?: string; limit: number },
): Promise<{ items: GalleryPhoto[]; nextCursor: string | null }> {
  const wedding = await publishedWedding(rawSlug);
  if (!wedding.galleryEnabled) throw notFoundError();
  const rows = await Photo.find({
    weddingId: wedding._id,
    hidden: false,
    ...(q.eventId ? { eventId: toObjectId(q.eventId) } : {}),
    ...afterCursor(q.cursor),
  })
    .sort({ createdAt: -1, _id: -1 })
    .limit(q.limit + 1)
    .lean();
  const page = rows.slice(0, q.limit);
  const events = await Event.find({ weddingId: wedding._id }).select("name").lean();
  const names = new Map(events.map((e) => [String(e._id), e.name]));
  return {
    items: page.map((p) => ({
      publicKey: p.publicKey,
      eventId: p.eventId ? String(p.eventId) : null,
      eventName: p.eventId ? (names.get(String(p.eventId)) ?? null) : null,
      ...(p.uploaderName ? { uploaderName: p.uploaderName } : {}),
      width: p.width,
      height: p.height,
      thumbUrl: `/api/public/photos/${p.publicKey}/thumb`,
      fullUrl: `/api/public/photos/${p.publicKey}/full`,
    })),
    nextCursor: rows.length > q.limit ? encodeCursor(page[page.length - 1]!) : null,
  };
}

/** A short-lived signed link to the photo's image or thumbnail, or the not-available answer. */
export async function getGalleryImageUrl(
  publicKey: string,
  kind: "thumb" | "full",
): Promise<string> {
  if (!PUBLIC_KEY.test(publicKey)) throw notFoundError();
  await connectDb();
  // The one lookup that can't start from a wedding: the address has only the photo's key. It is
  // 144 random bits with a unique index, and everything after this uses the photo's own weddingId.
  const photo = await Photo.findOne({ publicKey, hidden: false })
    .select("weddingId fileId thumbFileId")
    .lean();
  if (!photo) throw notFoundError();
  const wedding = await Wedding.exists({
    _id: photo.weddingId,
    websitePublished: true,
    galleryEnabled: true,
  });
  if (!wedding) throw notFoundError();
  const file = await FileRecord.findOne({
    _id: kind === "thumb" ? photo.thumbFileId : photo.fileId,
    weddingId: photo.weddingId,
    status: "ready",
    deleteFailedAt: { $exists: false },
  })
    .select("objectKey")
    .lean();
  if (!file) throw notFoundError();
  return createDownloadUrl(file.objectKey, GALLERY_IMAGE_TTL_SECONDS);
}
