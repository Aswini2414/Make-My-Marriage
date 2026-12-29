import "server-only";
import { randomBytes } from "node:crypto";
import { Types } from "mongoose";
import { connectDb, inTransaction, isDuplicateKey } from "@/lib/db";
import { storageCapBytes } from "@/lib/env";
import { ApiError, type ErrorCode } from "@/lib/errors";
import { assertUnderLimit, canLimitByIp, HOUR, MINUTE, recordHit, reserve } from "@/lib/rate-limit";
import { createUploadUrl, getObjectRange, headObject, UPLOAD_URL_TTL_SECONDS } from "@/lib/storage";
import { decryptToken, encryptToken, hashToken } from "@/lib/tokens";
import { Event } from "@/modules/events/model";
import { sweepMarkedFiles } from "@/modules/files/cleanup";
import { buildKey } from "@/modules/files/keys";
import { FileRecord } from "@/modules/files/model";
import { type FileDoc, markPhotoFileReady, usedAndPending } from "@/modules/files/service";
import { QrCode } from "@/modules/qr/model";
import { Wedding } from "@/modules/weddings/model";
import { Photo } from "./model";
import {
  type ConfirmInput,
  MAX_IMAGE_BYTES,
  MAX_PHOTOS_PER_UPLOAD,
  MAX_THUMB_BYTES,
  QR_TOKEN,
  type SignInput,
} from "./schema";

// What a guest or photographer can do through a QR code: see the upload page's details, ask for
// upload links, and confirm what arrived. No login: the token in the path is the only credential,
// and everything is read through the wedding the token belongs to. Never log a token, a key or a
// ticket.

const JPEG = "image/jpeg";
/** An unknown, malformed or deleted token: one answer, so a link can't be guessed by trying. */
const notFound = () => new ApiError("LINK_NOT_FOUND");

// Rate limits (docs: rateLimits). Gentle by design: a family on one Wi-Fi uploading 50 photos each
// stays far below them.
const MISSES = 20;
const MISS_WINDOW = 15 * MINUTE;
const INFO_PER_MINUTE = 60;
const SIGN_PER_IP = { limit: 15, window: 10 * MINUTE };
const SIGN_PER_CODE = { limit: 40, window: HOUR };
const SIGN_PER_WEDDING = { limit: 300, window: HOUR };
const CONFIRM_PER_IP = { limit: 30, window: 10 * MINUTE };
const CONFIRM_PER_CODE = { limit: 120, window: HOUR };
/** Photos signed for one wedding in an hour, however many requests it took. */
const PHOTOS_PER_WEDDING_HOUR = 1500;
/** A ticket (the guest's receipt for one signed pair) stays good this long. */
const TICKET_TTL_MS = HOUR;
const CONFIRM_PARALLEL = 5;

type Code = {
  _id: Types.ObjectId;
  weddingId: Types.ObjectId;
  eventId?: Types.ObjectId | null;
  uploadsEnabled: boolean;
};

/**
 * The code a token belongs to, or LINK_NOT_FOUND. Checked first, and only misses are counted, so
 * a working link is never held back by other people's mistakes from the same address.
 */
export async function resolveUploadToken(token: string, ip: string): Promise<Code> {
  await connectDb();
  const code = QR_TOKEN.test(token)
    ? await QrCode.findOne({ tokenHash: hashToken(token) })
        .select("weddingId eventId uploadsEnabled")
        .lean()
    : null;
  if (!code) {
    if (canLimitByIp(ip)) {
      const key = `upload-miss:ip:${ip}`;
      await assertUnderLimit(key, MISSES, MISS_WINDOW);
      await recordHit(key, MISS_WINDOW);
    }
    throw notFound();
  }
  return code as Code;
}

/** Takes a place in each limit, and gives them all back if one of them refuses. */
async function limits(
  list: { key: string; limit: number; window: number; when?: boolean }[],
): Promise<() => Promise<void>> {
  const given: (() => Promise<void>)[] = [];
  const releaseAll = async () => void (await Promise.all(given.map((release) => release())));
  try {
    for (const l of list) {
      if (l.when === false) continue;
      given.push(await reserve(l.key, l.limit, l.window, "UPLOADS_BUSY"));
    }
  } catch (err) {
    await releaseAll();
    throw err;
  }
  return releaseAll;
}

const byIp = (ip: string) => canLimitByIp(ip) && ip !== "unknown";

// ---- The upload page's details ----

export type UploadInfo =
  | { couple: Couple; uploadsOpen: false }
  | {
      couple: Couple;
      uploadsOpen: true;
      target:
        | { kind: "event"; name: string; date: string }
        | {
            kind: "wedding";
            weddingDate: string;
            events: { id: string; name: string; date: string }[];
          };
      limits: { maxPhotos: number; maxImageBytes: number; maxThumbBytes: number };
      gallery: { slug: string } | null;
    };
type Couple = { brideName: string; groomName: string };

export async function getUploadInfo(token: string, ip: string): Promise<UploadInfo> {
  const code = await resolveUploadToken(token, ip);
  await limits([
    { key: `upload-info:ip:${ip}`, limit: INFO_PER_MINUTE, window: MINUTE, when: byIp(ip) },
  ]);
  const wedding = await Wedding.findById(code.weddingId)
    .select("brideName groomName weddingDate slug websitePublished galleryEnabled")
    .lean();
  if (!wedding) throw notFound();
  const couple = { brideName: wedding.brideName, groomName: wedding.groomName };
  if (!code.uploadsEnabled) return { couple, uploadsOpen: false };
  let target: Extract<UploadInfo, { uploadsOpen: true }>["target"];
  if (code.eventId) {
    const event = await Event.findOne({ _id: code.eventId, weddingId: code.weddingId })
      .select("name date")
      .lean();
    if (!event) throw notFound();
    target = { kind: "event", name: event.name, date: event.date };
  } else {
    const events = await Event.find({ weddingId: code.weddingId })
      .select("name date")
      .sort({ date: 1, time: 1, _id: 1 })
      .lean();
    target = {
      kind: "wedding",
      weddingDate: wedding.weddingDate,
      events: events.map((e) => ({ id: String(e._id), name: e.name, date: e.date })),
    };
  }
  return {
    couple,
    uploadsOpen: true,
    target,
    limits: {
      maxPhotos: MAX_PHOTOS_PER_UPLOAD,
      maxImageBytes: MAX_IMAGE_BYTES,
      maxThumbBytes: MAX_THUMB_BYTES,
    },
    gallery: wedding.websitePublished && wedding.galleryEnabled ? { slug: wedding.slug } : null,
  };
}

// ---- Tickets ----

type Ticket = { m: string; t: string; q: string; e: string | null; x: number };

/** The guest's opaque receipt for one signed pair: encrypted, so no id or key can be read. */
const makeTicket = (t: Ticket) => encryptToken(JSON.stringify(t));

function readTicket(raw: string): Ticket | null {
  try {
    const t = JSON.parse(decryptToken(raw)) as Ticket;
    const ok =
      /^[0-9a-f]{24}$/.test(t.m) &&
      /^[0-9a-f]{24}$/.test(t.t) &&
      /^[0-9a-f]{24}$/.test(t.q) &&
      (t.e === null || /^[0-9a-f]{24}$/.test(t.e)) &&
      Number.isFinite(t.x);
    return ok ? t : null;
  } catch {
    return null;
  }
}

// ---- Signing ----

export type SignedUpload = {
  ticket: string;
  image: { url: string; headers: Record<string, string> };
  thumb: { url: string; headers: Record<string, string> };
};

export async function signUploads(
  token: string,
  ip: string,
  input: SignInput,
): Promise<{ uploads: SignedUpload[]; expiresIn: number }> {
  const code = await resolveUploadToken(token, ip);
  if (!code.uploadsEnabled) throw new ApiError("UPLOADS_OFF");
  const wid = code.weddingId;
  let eventId: Types.ObjectId | null = code.eventId ?? null;
  if (input.eventId) {
    const bad = (message: string) =>
      new ApiError("VALIDATION_FAILED", undefined, { fields: { eventId: message } });
    if (code.eventId) throw bad("This link is for one event already.");
    const chosen = new Types.ObjectId(input.eventId);
    if (!(await Event.exists({ _id: chosen, weddingId: wid }))) {
      throw bad("Choose one of the listed events.");
    }
    eventId = chosen;
  }
  const releaseLimits = await limits([
    { key: `upload-sign:ip:${ip}`, ...SIGN_PER_IP, when: byIp(ip) },
    { key: `upload-sign:code:${code._id}`, ...SIGN_PER_CODE },
    { key: `upload-sign:wedding:${wid}`, ...SIGN_PER_WEDDING },
  ]);
  // A refusal for the hourly total or for the storage cap gives the places back: the guest did
  // nothing wrong, and the real reason (not "too many requests") should keep showing.
  try {
    return await signPairs(code, wid, eventId, input);
  } catch (err) {
    if (err instanceof ApiError && (err.code === "UPLOADS_BUSY" || err.code === "STORAGE_FULL")) {
      await releaseLimits();
    }
    throw err;
  }
}

async function signPairs(
  code: Code,
  wid: Types.ObjectId,
  eventId: Types.ObjectId | null,
  input: SignInput,
): Promise<{ uploads: SignedUpload[]; expiresIn: number }> {
  const hourAgo = new Date(Date.now() - HOUR);
  const recent = await FileRecord.countDocuments({
    weddingId: wid,
    purpose: "photo",
    createdAt: { $gte: hourAgo },
  });
  if (recent + input.count > PHOTOS_PER_WEDDING_HOUR) {
    throw new ApiError("UPLOADS_BUSY", undefined, { retryAfterSeconds: 60 });
  }

  // Bytes promised: each photo may use up to its full allowance until it is confirmed.
  const cap = storageCapBytes();
  const reserved = input.count * (MAX_IMAGE_BYTES + MAX_THUMB_BYTES);
  if ((await usedAndPending(wid)) + reserved > cap) throw new ApiError("STORAGE_FULL");

  const pairs = Array.from({ length: input.count }, () => ({
    main: new Types.ObjectId(),
    thumb: new Types.ObjectId(),
  }));
  const record = (id: Types.ObjectId, purpose: "photo" | "photo-thumb", sizeBytes: number) => ({
    _id: id,
    weddingId: wid,
    purpose,
    objectKey: buildKey(wid, purpose, id, JPEG),
    contentType: JPEG,
    sizeBytes,
    status: "pending" as const,
  });
  const docs = pairs.flatMap((p) => [
    record(p.main, "photo", MAX_IMAGE_BYTES),
    record(p.thumb, "photo-thumb", MAX_THUMB_BYTES),
  ]);
  const ids = docs.map((d) => d._id);
  await FileRecord.insertMany(docs);
  try {
    // Count again now that these are recorded: requests that raced past the first check see each
    // other here, so a burst can't pass the cap.
    if ((await usedAndPending(wid)) > cap) throw new ApiError("STORAGE_FULL");
    const expires = Date.now() + TICKET_TTL_MS;
    const uploads = await Promise.all(
      pairs.map(async (p, i): Promise<SignedUpload> => {
        const [image, thumb] = await Promise.all([
          createUploadUrl(docs[i * 2]!.objectKey, JPEG),
          createUploadUrl(docs[i * 2 + 1]!.objectKey, JPEG),
        ]);
        return {
          ticket: makeTicket({
            m: String(p.main),
            t: String(p.thumb),
            q: String(code._id),
            e: eventId ? String(eventId) : null,
            x: expires,
          }),
          image: { url: image.url, headers: image.headers },
          thumb: { url: thumb.url, headers: thumb.headers },
        };
      }),
    );
    return { uploads, expiresIn: UPLOAD_URL_TTL_SECONDS };
  } catch (err) {
    await FileRecord.deleteMany({ _id: { $in: ids }, weddingId: wid, status: "pending" });
    throw err;
  }
}

// ---- Confirming ----

export type ConfirmResult = { ok: true } | { ok: false; code: ErrorCode };

const fail = (code: ErrorCode): ConfirmResult => ({ ok: false, code });

const newPublicKey = () => randomBytes(18).toString("base64url");

/** Marks a pair for deletion (they are removed from storage right after the confirm). */
async function rejectPair(
  wid: Types.ObjectId,
  ids: Types.ObjectId[],
  rejectedIds: Types.ObjectId[],
): Promise<void> {
  rejectedIds.push(...ids);
  await FileRecord.updateMany(
    { _id: { $in: ids }, weddingId: wid, deleteFailedAt: { $exists: false } },
    { deleteFailedAt: new Date() },
  );
}

class Rolled extends Error {}
/** The event was deleted while the photo was being saved. */
class EventGone extends Error {}

async function confirmOne(
  code: Code,
  photo: ConfirmInput["photos"][number],
  uploaderName: string | undefined,
  rejectedIds: Types.ObjectId[],
): Promise<ConfirmResult> {
  const wid = code.weddingId;
  const ticket = readTicket(photo.ticket);
  if (!ticket || ticket.q !== String(code._id) || ticket.x < Date.now())
    return fail("TOKEN_INVALID");
  const mainId = new Types.ObjectId(ticket.m);
  const thumbId = new Types.ObjectId(ticket.t);

  // Safe to repeat: a pair that was already saved is a success.
  if (await Photo.exists({ weddingId: wid, fileId: mainId })) return { ok: true };

  const files = await FileRecord.find({ _id: { $in: [mainId, thumbId] }, weddingId: wid }).lean();
  const main = files.find((f) => String(f._id) === ticket.m && f.purpose === "photo");
  const thumb = files.find((f) => String(f._id) === ticket.t && f.purpose === "photo-thumb");
  if (!main || !thumb) return fail("TOKEN_INVALID");
  if (
    main.status !== "pending" ||
    thumb.status !== "pending" ||
    main.deleteFailedAt ||
    thumb.deleteFailedAt
  ) {
    return fail("FILE_NOT_UPLOADED");
  }
  const eventId = ticket.e ? new Types.ObjectId(ticket.e) : null;
  if (eventId && !(await Event.exists({ _id: eventId, weddingId: wid }))) {
    await rejectPair(wid, [mainId, thumbId], rejectedIds);
    return fail("TOKEN_INVALID");
  }

  const [mainHead, thumbHead] = await Promise.all([
    headObject(main.objectKey),
    headObject(thumb.objectKey),
  ]);
  // Not there yet: the browser may still be sending it, so the pair stays pending for a retry.
  if (!mainHead || !thumbHead) return fail("FILE_NOT_UPLOADED");
  const base = (t: string) => t.split(";")[0]!.trim().toLowerCase();
  let rejected: ErrorCode | null = null;
  if (base(mainHead.contentType) !== JPEG || base(thumbHead.contentType) !== JPEG) {
    rejected = "FILE_TYPE_NOT_ALLOWED";
  } else if (mainHead.size > MAX_IMAGE_BYTES || thumbHead.size > MAX_THUMB_BYTES) {
    rejected = "FILE_TOO_LARGE";
  } else if (mainHead.size < 1 || thumbHead.size < 1) {
    rejected = "FILE_NOT_UPLOADED";
  }
  if (!rejected) {
    const [a, b] = await Promise.all([
      getObjectRange(main.objectKey, 0, 2),
      getObjectRange(thumb.objectKey, 0, 2),
    ]);
    const isJpeg = (x: Uint8Array | null) => !!x && x[0] === 0xff && x[1] === 0xd8 && x[2] === 0xff;
    if (!isJpeg(a) || !isJpeg(b)) rejected = "FILE_NOT_UPLOADED";
  }
  if (rejected) {
    await rejectPair(wid, [mainId, thumbId], rejectedIds);
    return fail(rejected);
  }

  try {
    await inTransaction(async (session) => {
      if (eventId) {
        // Touching the event makes this and a delete of that event collide, so one of them
        // starts over and sees the other: no photo can be saved under an event that just went.
        const touched = await Event.updateOne(
          { _id: eventId, weddingId: wid },
          { $currentDate: { updatedAt: true } },
          { session, timestamps: false },
        );
        if (touched.matchedCount === 0) throw new EventGone();
      }
      const ok =
        (await markPhotoFileReady(main as FileDoc, mainHead.size, session)) &&
        (await markPhotoFileReady(thumb as FileDoc, thumbHead.size, session));
      // Rolled back as a whole: a delete or the cleanup got to one of the files first.
      if (!ok) throw new Rolled();
      await Photo.create(
        [
          {
            weddingId: wid,
            qrCodeId: code._id,
            ...(eventId ? { eventId } : {}),
            publicKey: newPublicKey(),
            fileId: mainId,
            thumbFileId: thumbId,
            width: photo.width,
            height: photo.height,
            ...(uploaderName ? { uploaderName } : {}),
          },
        ],
        { session },
      );
    });
  } catch (err) {
    // Two confirms of one ticket together: the other one saved it, so this is a success too.
    if (isDuplicateKey(err) || (await Photo.exists({ weddingId: wid, fileId: mainId }))) {
      return { ok: true };
    }
    if (err instanceof EventGone) {
      await rejectPair(wid, [mainId, thumbId], rejectedIds);
      return fail("TOKEN_INVALID");
    }
    if (err instanceof Rolled) return fail("FILE_NOT_UPLOADED");
    throw err;
  }
  return { ok: true };
}

export async function confirmUploads(
  token: string,
  ip: string,
  input: ConfirmInput,
): Promise<{ results: ConfirmResult[] }> {
  const code = await resolveUploadToken(token, ip);
  if (!code.uploadsEnabled) throw new ApiError("UPLOADS_OFF");
  await limits([
    { key: `upload-confirm:ip:${ip}`, ...CONFIRM_PER_IP, when: byIp(ip) },
    { key: `upload-confirm:code:${code._id}`, ...CONFIRM_PER_CODE },
  ]);
  const results: ConfirmResult[] = new Array(input.photos.length);
  const rejectedIds: Types.ObjectId[] = [];
  let next = 0;
  const worker = async () => {
    for (let i = next++; i < input.photos.length; i = next++) {
      results[i] = await confirmOne(
        code,
        input.photos[i]!,
        input.uploaderName || undefined,
        rejectedIds,
      );
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(CONFIRM_PARALLEL, input.photos.length) }, worker),
  );
  // The pairs this call rejected were marked; take just those out of storage now (anything else
  // left marked is the scheduled cleanup's job, not this guest's request).
  if (rejectedIds.length) await sweepMarkedFiles(code.weddingId, rejectedIds.length, rejectedIds);
  return { results };
}
