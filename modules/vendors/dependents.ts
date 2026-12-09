import "server-only";
import type { ClientSession, Types } from "mongoose";
import { SharedVendor, Vendor } from "./model";
import { releaseEntry } from "./share";

// What happens to vendors when something they point at is deleted ("What a delete affects",
// docs/database-design.md). Callers pass their transaction's `session`.
// Deleting a vendor itself is `deleteVendor` in service.ts.

type EventIds = { weddingId: Types.ObjectId; eventId: Types.ObjectId };

/** Vendors that serve this event. */
export const countEventVendors = ({ weddingId, eventId }: EventIds) =>
  Vendor.countDocuments({ weddingId, eventIds: eventId });

/** The vendors stay; the event just comes out of the ones that served it. */
export async function unlinkEventFromVendors(
  { weddingId, eventId }: EventIds,
  session: ClientSession,
): Promise<void> {
  await Vendor.updateMany(
    { weddingId, eventIds: eventId },
    { $pull: { eventIds: eventId } },
    { session },
  );
}

/**
 * Deleting a wedding: takes its contribution back out of the shared directory (an entry goes
 * unless another wedding still shares the same business), withdraws its reports, and deletes its
 * vendors. In the wedding delete's transaction.
 */
export async function removeWeddingVendors(
  weddingId: Types.ObjectId,
  session: ClientSession,
): Promise<void> {
  const shared = await Vendor.find({
    weddingId,
    sharedWithCommunity: true,
    sharedVendorId: { $exists: true },
  })
    .select("sharedVendorId")
    .session(session)
    .lean();
  const entryIds = [...new Set(shared.map((v) => String(v.sharedVendorId)))];
  for (const entryId of entryIds) {
    const owned = shared.find((v) => String(v.sharedVendorId) === entryId)!.sharedVendorId;
    await releaseEntry(weddingId, owned, { wholeWedding: weddingId }, session);
  }
  await Vendor.deleteMany({ weddingId }, { session });
  await SharedVendor.updateMany(
    { reportedByWeddingIds: weddingId },
    { $pull: { reportedByWeddingIds: weddingId } },
    { session },
  );
}
