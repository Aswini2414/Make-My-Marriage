import "server-only";
import type { ClientSession, Types } from "mongoose";
import { Expense, Gift } from "./model";

// What happens to money records when something they point at is deleted ("What a delete
// affects", docs/database-design.md). The money was spent and the gift was given, so the records
// are always kept; only the link goes. Callers pass their transaction's `session`.
// Deleting a whole wedding removes both collections in `deleteWedding`.

type EventIds = { weddingId: Types.ObjectId; eventId: Types.ObjectId };

export const countEventExpenses = ({ weddingId, eventId }: EventIds) =>
  Expense.countDocuments({ weddingId, eventId });

export const countEventGifts = ({ weddingId, eventId }: EventIds) =>
  Gift.countDocuments({ weddingId, eventId });

export async function unlinkEventFromExpenses(
  { weddingId, eventId }: EventIds,
  session: ClientSession,
): Promise<void> {
  await Expense.updateMany({ weddingId, eventId }, { $unset: { eventId: 1 } }, { session });
}

export async function unlinkEventFromGifts(
  { weddingId, eventId }: EventIds,
  session: ClientSession,
): Promise<void> {
  await Gift.updateMany({ weddingId, eventId }, { $unset: { eventId: 1 } }, { session });
}

/** The gift stays, with the copy of the giver's name it already holds. */
export async function unlinkGuestsFromGifts(
  weddingId: Types.ObjectId,
  guestIds: Types.ObjectId[],
  session: ClientSession,
): Promise<void> {
  await Gift.updateMany(
    { weddingId, guestId: { $in: guestIds } },
    { $unset: { guestId: 1 } },
    { session },
  );
}

/** How many gifts point at each of these guests (only guests with at least one are in the map). */
export async function giftCountsByGuest(
  weddingId: Types.ObjectId,
  guestIds: Types.ObjectId[],
): Promise<Map<string, number>> {
  if (guestIds.length === 0) return new Map();
  const rows = await Gift.aggregate<{ _id: Types.ObjectId; n: number }>([
    { $match: { weddingId, guestId: { $in: guestIds } } },
    { $group: { _id: "$guestId", n: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r.n]));
}

/**
 * Deleting a vendor (in the vendor delete's transaction): its expenses stay, since the money was
 * spent. They keep a copy of the vendor's name and lose the link, the same idea as a gift that
 * keeps its giver's name when the guest is deleted.
 */
export async function keepVendorNameOnExpenses(
  weddingId: Types.ObjectId,
  vendorId: Types.ObjectId,
  vendorName: string,
  session: ClientSession,
): Promise<void> {
  await Expense.updateMany(
    { weddingId, vendorId },
    { $set: { vendorName }, $unset: { vendorId: 1 } },
    { session },
  );
}
