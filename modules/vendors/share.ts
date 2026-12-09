import "server-only";
import type { ClientSession, Types } from "mongoose";
import { ApiError } from "@/lib/errors";
import { SharedVendor, Vendor, type VendorAttrs } from "./model";
import { MAX_VENDORS, type VendorCategory } from "./schema";

// Publishing a vendor's BUSINESS DETAILS to the community directory, and taking them back.
//
// Only `businessDetails` ever reaches the directory: name, category, city, phone and the two
// links. A quote, notes, contact person, email, linked events and payments are never read here.
// Every function takes the caller's transaction `session`, so a publish and a release of the same
// entry collide (publishing writes to the entry) and one of them retries: an entry is never
// deleted from under a wedding that has just linked to it.

export type VendorDoc = VendorAttrs & { _id: Types.ObjectId };

type Details = {
  name: string;
  category: VendorCategory;
  city: string;
  phone?: string | null;
  mapsLink?: string | null;
  websiteLink?: string | null;
};

/** The only fields a directory entry is made from. */
export function businessDetails(v: Details) {
  return {
    name: v.name,
    category: v.category,
    city: v.city,
    ...(v.phone ? { phone: v.phone } : {}),
    ...(v.mapsLink ? { mapsLink: v.mapsLink } : {}),
    ...(v.websiteLink ? { websiteLink: v.websiteLink } : {}),
  };
}

const squash = (text: string) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");

/** The same business however its name and city are spaced or capitalised. */
export const matchKeyOf = (name: string, city: string) => `${squash(name)}|${squash(city)}`;

export function sameBusinessDetails(a: Details, b: Details): boolean {
  return (
    a.name === b.name &&
    a.category === b.category &&
    a.city === b.city &&
    (a.phone ?? "") === (b.phone ?? "") &&
    (a.mapsLink ?? "") === (b.mapsLink ?? "") &&
    (a.websiteLink ?? "") === (b.websiteLink ?? "")
  );
}

/**
 * Two weddings publishing the same business at the same moment both try to create its entry; the
 * unique `matchKey` lets one win. The other starts again and finds the entry, so it links to it.
 */
export async function retryOnDuplicate<T>(attempt: () => Promise<T>): Promise<T> {
  try {
    return await attempt();
  } catch (err) {
    if ((err as { code?: number }).code === 11000) return attempt();
    throw err;
  }
}

/** A directory entry with no way to reach it isn't useful. */
export function assertShareable(v: Pick<Details, "phone" | "mapsLink">): void {
  if (v.phone || v.mapsLink) return;
  const message = "Add a phone number or a Google Maps link before sharing.";
  throw new ApiError("SHARE_NEEDS_CONTACT", message, { fields: { sharedWithCommunity: message } });
}

/** A wedding keeps at most MAX_VENDORS vendors, so the list (which is not paginated) stays small. */
export async function assertRoom(wid: Types.ObjectId, session?: ClientSession): Promise<void> {
  const count = await Vendor.countDocuments({ weddingId: wid }).session(session ?? null);
  if (count >= MAX_VENDORS) {
    throw new ApiError("VALIDATION_FAILED", `You can keep up to ${MAX_VENDORS} vendors.`);
  }
}

/**
 * The entries that are this business: the same name and city, or the same phone in the same
 * category and city (a renamed business). A phone number alone is not enough, since a venue and
 * its caterer can share a front desk.
 */
const sameBusinessFilter = (d: Pick<Details, "name" | "city" | "category" | "phone">) => ({
  $or: [
    { matchKey: matchKeyOf(d.name, d.city) },
    ...(d.phone ? [{ phone: d.phone, category: d.category, city: d.city }] : []),
  ],
});

/**
 * Deletes an entry. Weddings that copied it keep their vendor, which just stops pointing at it,
 * so nothing is left referring to a listing that is gone.
 */
async function deleteEntry(entryId: Types.ObjectId, session: ClientSession): Promise<void> {
  await SharedVendor.deleteOne({ _id: entryId }, { session });
  await Vendor.updateMany(
    { sharedVendorId: entryId },
    { $unset: { sharedVendorId: 1 }, sharedWithCommunity: false },
    { session },
  );
}

/**
 * Finds the entry for this business, by name and city or by phone, or creates it. A match is
 * linked to, never overwritten: only the wedding that published an entry refreshes it.
 */
export async function publishEntry(
  wid: Types.ObjectId,
  vendor: Details,
  session: ClientSession,
): Promise<{ entryId: Types.ObjectId; linkedExisting: boolean }> {
  const details = businessDetails(vendor);
  const matchKey = matchKeyOf(details.name, details.city);
  const existing = await SharedVendor.findOne(sameBusinessFilter(details))
    .select("_id")
    .session(session)
    .lean();
  if (existing) {
    // A write, so a concurrent release of this entry cannot delete it unseen.
    await SharedVendor.updateOne(
      { _id: existing._id },
      { $currentDate: { updatedAt: true } },
      { session },
    );
    return { entryId: existing._id, linkedExisting: true };
  }
  const [entry] = await SharedVendor.create([{ ...details, matchKey, addedByWeddingId: wid }], {
    session,
  });
  return { entryId: entry!._id, linkedExisting: false };
}

/** Marks the vendor as published under this entry. */
export async function linkToEntry(
  vendorId: Types.ObjectId,
  entryId: Types.ObjectId,
  session: ClientSession,
): Promise<void> {
  await Vendor.updateOne(
    { _id: vendorId },
    { sharedWithCommunity: true, sharedVendorId: entryId },
    { session },
  );
}

type Leaving = { vendorId: Types.ObjectId } | { wholeWedding: Types.ObjectId };

/**
 * Takes one wedding's contribution back. If no other vendor still shares the entry it is deleted;
 * otherwise it stays, and if this wedding was its owner it passes to another wedding that shares
 * it. `leaving` names what is going away: one vendor, or every vendor of a wedding.
 */
export async function releaseEntry(
  wid: Types.ObjectId,
  entryId: Types.ObjectId | null | undefined,
  leaving: Leaving,
  session: ClientSession,
): Promise<void> {
  if (!entryId) return;
  const entry = await SharedVendor.findById(entryId)
    .select("addedByWeddingId")
    .session(session)
    .lean();
  if (!entry) return;
  const other = await Vendor.findOne({
    sharedVendorId: entryId,
    sharedWithCommunity: true,
    ...("vendorId" in leaving ? { _id: { $ne: leaving.vendorId } } : { weddingId: { $ne: wid } }),
  })
    .select("weddingId")
    .session(session)
    .lean();
  if (!other) {
    await deleteEntry(entryId, session);
  } else if (
    String(entry.addedByWeddingId) === String(wid) &&
    String(other.weddingId) !== String(wid)
  ) {
    await SharedVendor.updateOne(
      { _id: entryId },
      { addedByWeddingId: other.weddingId },
      { session },
    );
  }
}

/**
 * A vendor that was already shared has new details, or sharing was switched on or off. `before`
 * and `after` are the vendor around the edit. Runs in the edit's transaction.
 */
export async function reconcileShare(
  wid: Types.ObjectId,
  before: VendorDoc,
  after: VendorDoc,
  wantShared: boolean,
  session: ClientSession,
): Promise<void> {
  const wasShared = before.sharedWithCommunity;
  if (!wasShared && !wantShared) return;

  if (wasShared && !wantShared) {
    await releaseEntry(wid, before.sharedVendorId, { vendorId: before._id }, session);
    await Vendor.updateOne(
      { _id: before._id },
      { sharedWithCommunity: false, $unset: { sharedVendorId: 1 } },
      { session },
    );
    return;
  }

  if (!wasShared) {
    const { entryId } = await publishEntry(wid, after, session);
    await linkToEntry(after._id, entryId, session);
    return;
  }

  // Shared before and still shared: only changed business details matter.
  if (sameBusinessDetails(before, after)) return;
  const entry = after.sharedVendorId
    ? await SharedVendor.findById(after.sharedVendorId).session(session).lean()
    : null;
  const key = matchKeyOf(after.name, after.city);
  if (entry && String(entry.addedByWeddingId) === String(wid)) {
    // This wedding published it, so its edit refreshes the listing, unless the new details
    // are another business that is already listed.
    const clash = await SharedVendor.exists({
      _id: { $ne: entry._id },
      ...sameBusinessFilter(after),
    }).session(session);
    if (!clash) {
      const details = businessDetails(after);
      const unset = {
        ...(details.phone ? {} : { phone: 1 }),
        ...(details.mapsLink ? {} : { mapsLink: 1 }),
        ...(details.websiteLink ? {} : { websiteLink: 1 }),
      };
      await SharedVendor.updateOne(
        { _id: entry._id },
        {
          $set: { ...details, matchKey: key },
          ...(Object.keys(unset).length ? { $unset: unset } : {}),
        },
        { session },
      );
      return;
    }
  } else if (entry && entry.matchKey === key) {
    // Someone else's listing for the same business: this edit is not theirs to apply.
    return;
  }
  // A different business now: leave the old listing and join (or create) the right one.
  await releaseEntry(wid, entry?._id, { vendorId: before._id }, session);
  const { entryId } = await publishEntry(wid, after, session);
  await linkToEntry(after._id, entryId, session);
}
