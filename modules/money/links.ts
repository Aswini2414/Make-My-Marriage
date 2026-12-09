import "server-only";
import type { ClientSession, Types } from "mongoose";
import { ApiError } from "@/lib/errors";
import { toObjectId } from "@/lib/ids";
import { Event } from "@/modules/events/model";
import { Guest } from "@/modules/guests/model";
import { Vendor } from "@/modules/vendors/model";
import { Wedding } from "@/modules/weddings/model";

// What an expense or a gift may point at, and the helpers the two lists share.
//
// A referenced event or guest is WRITTEN to (its updatedAt) inside the caller's transaction, not
// only read. That way saving a link and deleting its target collide, one of them retries, and no
// record is left pointing at something that is gone.

const fieldError = (field: string, message: string) =>
  new ApiError("VALIDATION_FAILED", undefined, { fields: { [field]: message } });

/**
 * A new record is saved in a transaction that also writes to its wedding. Deleting the wedding is
 * a transaction too, so the two collide: either the record is removed with the wedding, or the
 * save finds the wedding gone and answers 404. Nothing is left behind with a dead weddingId.
 */
export async function touchWedding(wid: Types.ObjectId, session: ClientSession): Promise<void> {
  const { matchedCount } = await Wedding.updateOne(
    { _id: wid },
    { $currentDate: { updatedAt: true } },
    { session },
  );
  if (matchedCount !== 1) throw new ApiError("NOT_FOUND");
}

/** The event must be this wedding's. Unknown and other weddings' ids answer alike. */
export async function linkEvent(
  wid: Types.ObjectId,
  eventId: string,
  session: ClientSession,
): Promise<Types.ObjectId> {
  const id = toObjectId(eventId);
  const { matchedCount } = await Event.updateOne(
    { _id: id, weddingId: wid },
    { $currentDate: { updatedAt: true } },
    { session },
  );
  if (matchedCount !== 1) throw fieldError("eventId", "Choose an event from this wedding.");
  return id;
}

/** The vendor must be this wedding's. Unknown and other weddings' ids answer alike. */
export async function linkVendor(
  wid: Types.ObjectId,
  vendorId: string,
  session: ClientSession,
): Promise<Types.ObjectId> {
  const id = toObjectId(vendorId);
  const { matchedCount } = await Vendor.updateOne(
    { _id: id, weddingId: wid },
    { $currentDate: { updatedAt: true } },
    { session },
  );
  if (matchedCount !== 1) throw fieldError("vendorId", "Choose a vendor from your list.");
  return id;
}

/** The guest must be this wedding's. Returns the name the gift keeps a copy of. */
export async function linkGuest(
  wid: Types.ObjectId,
  guestId: string,
  session: ClientSession,
): Promise<{ id: Types.ObjectId; name: string }> {
  const id = toObjectId(guestId);
  const guest = await Guest.findOneAndUpdate(
    { _id: id, weddingId: wid },
    { $currentDate: { updatedAt: true } },
    { session },
  )
    .select("name")
    .lean();
  if (!guest) throw fieldError("guestId", "Choose a guest from this wedding.");
  return { id, name: guest.name };
}

/** Names of the events these records point at. */
export async function eventNames(
  wid: Types.ObjectId,
  ids: (Types.ObjectId | null | undefined)[],
): Promise<Map<string, string>> {
  const wanted = [...new Set(ids.filter(Boolean).map(String))];
  if (wanted.length === 0) return new Map();
  const events = await Event.find({ weddingId: wid, _id: { $in: wanted } })
    .select("name")
    .lean();
  return new Map(events.map((e) => [String(e._id), e.name]));
}

/** Names of the vendors these expenses point at. */
export async function vendorNames(
  wid: Types.ObjectId,
  ids: (Types.ObjectId | null | undefined)[],
): Promise<Map<string, string>> {
  const wanted = [...new Set(ids.filter(Boolean).map(String))];
  if (wanted.length === 0) return new Map();
  const vendors = await Vendor.find({ weddingId: wid, _id: { $in: wanted } })
    .select("name")
    .lean();
  return new Map(vendors.map((v) => [String(v._id), v.name]));
}

export const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Text search over a few fields, as typed, ignoring case. */
export const searchIn = (q: string, fields: string[]) => {
  const pattern = { $regex: escapeRegex(q), $options: "i" };
  return { $or: fields.map((field) => ({ [field]: pattern })) };
};

// ---- keyset cursors ----

// The cursor remembers the last row of the page (its sort value and id), not a page number, so a
// record added or deleted while someone scrolls cannot repeat or skip a row.
export function encodeCursor(value: string | number, id: unknown): string {
  return Buffer.from(JSON.stringify([value, String(id)])).toString("base64url");
}

const badCursor = () => fieldError("cursor", "That page isn't valid.");

export function decodeCursor<T extends "string" | "number">(
  cursor: string,
  type: T,
  /** Whether a text value is one this list could have produced (a date, for expenses). */
  isValid?: (value: string) => boolean,
): { value: T extends "string" ? string : number; id: Types.ObjectId } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(cursor, "base64url").toString());
  } catch {
    throw badCursor();
  }
  if (!Array.isArray(parsed) || parsed.length !== 2) throw badCursor();
  const [value, id] = parsed as [unknown, unknown];
  if (typeof value !== type) throw badCursor();
  if (typeof value === "string" && isValid && !isValid(value)) throw badCursor();
  // A number is a moment in time: a finite one can still be beyond what a Date can hold.
  if (type === "number" && Number.isNaN(new Date(value as number).getTime())) throw badCursor();
  if (typeof id !== "string" || !/^[0-9a-f]{24}$/i.test(id)) throw badCursor();
  return { value: value as never, id: toObjectId(id) };
}
