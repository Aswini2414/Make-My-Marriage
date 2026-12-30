import "server-only";
import type { Types } from "mongoose";
import { connectDb, isDuplicateKey } from "@/lib/db";
import { appUrl, storageCapBytes } from "@/lib/env";
import { ApiError } from "@/lib/errors";
import { toObjectId } from "@/lib/ids";
import { decryptToken, encryptToken, generateToken, hashToken } from "@/lib/tokens";
import { Event } from "@/modules/events/model";
import { Photo } from "@/modules/photos/model";
import { Wedding } from "@/modules/weddings/model";
import { QrCode } from "./model";

// QR codes for photo upload: one for the whole wedding and one per event. They are made with the
// wedding and the event, and also on first read here, so none is ever missing and, because of the
// unique index on { weddingId, eventId }, never doubled.

export const WHOLE_WEDDING_LABEL = "Whole wedding";

/** Makes the code if it is missing. Safe to call at the same time from many requests. */
async function ensureCode(
  weddingId: Types.ObjectId,
  eventId: Types.ObjectId | null,
  label: string,
): Promise<void> {
  const token = generateToken();
  try {
    await QrCode.updateOne(
      eventId ? { weddingId, eventId } : { weddingId, eventId: { $exists: false } },
      {
        $setOnInsert: {
          weddingId,
          ...(eventId ? { eventId } : {}),
          label: label.slice(0, 80) || "Event",
          tokenHash: hashToken(token),
          tokenEnc: encryptToken(token),
          uploadsEnabled: true,
        },
      },
      { upsert: true },
    );
  } catch (err) {
    // Another request made it a moment earlier: that is what we wanted.
    if (!isDuplicateKey(err)) throw err;
  }
}

/** The code of a new event. Never fails the event: the first read makes any that is missing. */
export async function ensureEventCode(
  weddingId: Types.ObjectId,
  eventId: Types.ObjectId,
  name: string,
): Promise<void> {
  try {
    await ensureCode(weddingId, eventId, name);
  } catch {
    console.error(`[qr] code for an event of wedding ${weddingId} left for the first read`);
  }
}

/** Makes every missing code of the wedding: the whole-wedding one and one per event. */
export async function ensureQrCodes(weddingId: Types.ObjectId): Promise<void> {
  const [events, codes] = await Promise.all([
    Event.find({ weddingId }).select("name").lean(),
    QrCode.find({ weddingId }).select("eventId").lean(),
  ]);
  const have = new Set(codes.map((c) => (c.eventId ? String(c.eventId) : "whole")));
  if (!have.has("whole")) await ensureCode(weddingId, null, WHOLE_WEDDING_LABEL);
  for (const e of events) {
    if (!have.has(String(e._id))) await ensureCode(weddingId, e._id, e.name);
  }
}

export type QrCodeView = {
  id: string;
  label: string;
  eventId: string | null;
  uploadsOpen: boolean;
  uploadUrl: string;
  photoCount: number;
};

export type QrCodeList = {
  items: QrCodeView[];
  storage: { usedBytes: number; capBytes: number; photoCount: number };
};

/** The upload page's address for a token. */
export function uploadUrlFor(token: string): string {
  return `${appUrl().replace(/\/+$/, "")}/u/${token}`;
}

/** The whole-wedding code first, then one per event by date, with photo counts and storage. */
export async function listQrCodes(weddingId: string): Promise<QrCodeList> {
  await connectDb();
  const wid = toObjectId(weddingId);
  await ensureQrCodes(wid);
  const [codes, events, counts, wedding] = await Promise.all([
    QrCode.find({ weddingId: wid }).select("+tokenEnc").lean(),
    Event.find({ weddingId: wid })
      .select("name date time")
      .sort({ date: 1, time: 1, _id: 1 })
      .lean(),
    // Counted by event, not by code: a guest on the whole-wedding code can choose an event.
    Photo.aggregate<{ _id: Types.ObjectId | null; n: number }>([
      { $match: { weddingId: wid } },
      { $group: { _id: "$eventId", n: { $sum: 1 } } },
    ]),
    Wedding.findById(wid).select("storageUsedBytes").lean(),
  ]);
  const perEvent = new Map(counts.filter((c) => c._id).map((c) => [String(c._id), c.n]));
  const total = counts.reduce((sum, c) => sum + c.n, 0);
  const byEvent = new Map(codes.filter((c) => c.eventId).map((c) => [String(c.eventId), c]));
  const view = (c: (typeof codes)[number], label: string): QrCodeView => ({
    id: String(c._id),
    label,
    eventId: c.eventId ? String(c.eventId) : null,
    uploadsOpen: c.uploadsEnabled,
    uploadUrl: uploadUrlFor(decryptToken(c.tokenEnc)),
    photoCount: c.eventId ? (perEvent.get(String(c.eventId)) ?? 0) : total,
  });
  const items: QrCodeView[] = [];
  const whole = codes.find((c) => !c.eventId);
  if (whole) items.push(view(whole, WHOLE_WEDDING_LABEL));
  for (const e of events) {
    const code = byEvent.get(String(e._id));
    if (code) items.push(view(code, e.name));
  }
  return {
    items,
    storage: {
      usedBytes: wedding?.storageUsedBytes ?? 0,
      capBytes: storageCapBytes(),
      photoCount: total,
    },
  };
}

export async function setUploadsOpen(
  weddingId: string,
  id: string,
  uploadsOpen: boolean,
): Promise<QrCodeView> {
  await connectDb();
  const wid = toObjectId(weddingId);
  const code = await QrCode.findOneAndUpdate(
    { _id: toObjectId(id), weddingId: wid },
    { uploadsEnabled: uploadsOpen },
    { returnDocument: "after" },
  )
    .select("+tokenEnc")
    .lean();
  if (!code) throw new ApiError("NOT_FOUND");
  const [event, count] = await Promise.all([
    code.eventId
      ? Event.findOne({ _id: code.eventId, weddingId: wid }).select("name").lean()
      : null,
    Photo.countDocuments({ weddingId: wid, ...(code.eventId ? { eventId: code.eventId } : {}) }),
  ]);
  return {
    id: String(code._id),
    label: code.eventId ? (event?.name ?? code.label) : WHOLE_WEDDING_LABEL,
    eventId: code.eventId ? String(code.eventId) : null,
    uploadsOpen: code.uploadsEnabled,
    uploadUrl: uploadUrlFor(decryptToken(code.tokenEnc)),
    photoCount: count,
  };
}
