import "server-only";
import type { Types } from "mongoose";
import { connectDb, inTransaction } from "@/lib/db";
import { ApiError } from "@/lib/errors";
import { toObjectId } from "@/lib/ids";
import { HOUR, reserve } from "@/lib/rate-limit";
import { decodeCursor, encodeCursor, escapeRegex, touchWedding } from "@/modules/money/links";
import { SharedVendor, type SharedVendorAttrs, Vendor } from "./model";
import type { BrowseSharedQuery, VendorCategory } from "./schema";
import { assertCategory, vendorItem } from "./service";
import { assertRoom, type VendorDoc } from "./share";
import type { SharedVendorItem, SharedVendorList, VendorItem } from "./types";

// The community directory: browsing, copying an entry into a wedding's own list, and reporting.
// Publishing and taking back are in share.ts and service.ts.
//
// PRIVACY: an entry holds business details only, and `toSharedItem` below names every field a
// route may return. The wedding that published an entry, who reported it and the match key are
// never read into a response, so no future field added to the model can leak by accident.

export const ADDS_PER_HOUR = 60;
export const REPORTS_PER_HOUR = 10;
/** An entry reported by this many different weddings is hidden from browsing. */
export const REPORTS_TO_HIDE = 3;

type EntryDoc = Pick<
  SharedVendorAttrs,
  "name" | "category" | "city" | "phone" | "mapsLink" | "websiteLink" | "useCount"
> & { _id: Types.ObjectId };

/** The only shape a directory entry ever leaves the server in. */
export function toSharedItem(entry: EntryDoc, myVendorId?: string): SharedVendorItem {
  return {
    id: String(entry._id),
    name: entry.name,
    category: entry.category as VendorCategory,
    city: entry.city,
    ...(entry.phone ? { phone: entry.phone } : {}),
    ...(entry.mapsLink ? { mapsLink: entry.mapsLink } : {}),
    ...(entry.websiteLink ? { websiteLink: entry.websiteLink } : {}),
    useCount: entry.useCount,
    inMyList: !!myVendorId,
    ...(myVendorId ? { myVendorId } : {}),
  };
}

/** The fields read from the database for an item: nothing else is even loaded. */
const ITEM_FIELDS = "name category city phone mapsLink websiteLink useCount";

/**
 * Most used first, then newest. Hidden entries are not returned, and neither are entries this
 * wedding has reported. Category and city are optional.
 */
export async function browseShared(
  weddingId: string,
  query: BrowseSharedQuery,
): Promise<SharedVendorList> {
  await connectDb();
  const wid = toObjectId(weddingId);
  if (query.category) assertCategory(query.category);
  const match: Record<string, unknown> = {
    hidden: false,
    reportedByWeddingIds: { $ne: wid },
    ...(query.category ? { category: query.category } : {}),
    ...(query.city ? { city: query.city } : {}),
    ...(query.q ? { name: { $regex: escapeRegex(query.q), $options: "i" } } : {}),
  };
  let pageMatch = match;
  if (query.cursor) {
    const { value, id } = decodeCursor(query.cursor, "number");
    pageMatch = {
      ...match,
      $and: [{ $or: [{ useCount: { $lt: value } }, { useCount: value, _id: { $lt: id } }] }],
    };
  }
  const found = await SharedVendor.find(pageMatch)
    .select(ITEM_FIELDS)
    .sort({ useCount: -1, _id: -1 })
    .limit(query.limit + 1)
    .lean<EntryDoc[]>();
  const page = found.slice(0, query.limit);
  const last = page[page.length - 1];
  // This wedding's own vendors only: their ids are what the "Open vendor" links need.
  const copies = await Vendor.find({
    weddingId: wid,
    sharedVendorId: { $in: page.map((e) => e._id) },
  })
    .select("sharedVendorId")
    .lean();
  const mine = new Map(copies.map((v) => [String(v.sharedVendorId), String(v._id)]));
  return {
    items: page.map((e) => toSharedItem(e, mine.get(String(e._id)))),
    ...(found.length > query.limit && last
      ? { nextCursor: encodeCursor(last.useCount, last._id) }
      : {}),
  };
}

/** The cities that have visible entries, for the filter. */
export async function sharedCities(category?: string): Promise<string[]> {
  await connectDb();
  if (category) assertCategory(category);
  const cities = await SharedVendor.distinct("city", {
    hidden: false,
    ...(category ? { category: category as VendorCategory } : {}),
  });
  return (cities as string[]).sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
}

/** Copies an entry into this wedding's own list as "shortlisted". */
export async function addFromDirectory(
  weddingId: string,
  userId: string,
  entryId: string,
): Promise<VendorItem> {
  await connectDb();
  const wid = toObjectId(weddingId);
  const id = toObjectId(entryId);
  const release = await reserve(`vendor-add:${userId}`, ADDS_PER_HOUR, HOUR);
  try {
    const created = await inTransaction(async (session) => {
      await touchWedding(wid, session);
      const entry = await SharedVendor.findOne({ _id: id, hidden: false })
        .select(ITEM_FIELDS)
        .session(session)
        .lean<EntryDoc>();
      if (!entry) throw new ApiError("NOT_FOUND");
      if (await Vendor.exists({ weddingId: wid, sharedVendorId: id }).session(session)) {
        throw new ApiError("VENDOR_ALREADY_ADDED");
      }
      await assertRoom(wid, session);
      // A write to the entry: two requests adding it at once collide, and the one that retries
      // sees the other's copy and is refused as a duplicate.
      await SharedVendor.updateOne({ _id: id }, { $inc: { useCount: 1 } }, { session });
      const [doc] = await Vendor.create(
        [
          {
            weddingId: wid,
            name: entry.name,
            category: entry.category,
            city: entry.city,
            ...(entry.phone ? { phone: entry.phone } : {}),
            ...(entry.mapsLink ? { mapsLink: entry.mapsLink } : {}),
            ...(entry.websiteLink ? { websiteLink: entry.websiteLink } : {}),
            status: "shortlisted",
            eventIds: [],
            // Copied from the directory, not published by this wedding.
            sharedWithCommunity: false,
            sharedVendorId: id,
          },
        ],
        { session },
      );
      return doc!.toObject() as VendorDoc;
    });
    return await vendorItem(wid, created);
  } catch (err) {
    await release();
    throw err;
  }
}

/**
 * Reports an entry as wrong or spam. One report counts per wedding, however often it is sent,
 * and the third wedding to report hides the entry. One atomic update, so two reports at the same
 * moment cannot miss the threshold.
 */
export async function reportShared(
  weddingId: string,
  userId: string,
  entryId: string,
): Promise<void> {
  await connectDb();
  const wid = toObjectId(weddingId);
  const id = toObjectId(entryId);
  const release = await reserve(`vendor-report:${userId}`, REPORTS_PER_HOUR, HOUR);
  try {
    // A wedding that published the entry, or still shares it, cannot report it: its report would
    // count towards hiding a listing it stands behind (or a competitor's, from a throwaway wedding
    // that also lists the business). Answered like any report, so nothing is revealed.
    const own = await SharedVendor.exists({ _id: id, hidden: false, addedByWeddingId: wid });
    const shares = own
      ? null
      : await Vendor.exists({ weddingId: wid, sharedVendorId: id, sharedWithCommunity: true });
    if (own || shares) return;
    const reported = await SharedVendor.findOneAndUpdate(
      { _id: id, hidden: false },
      [
        {
          $set: {
            reportedByWeddingIds: {
              $setUnion: [{ $ifNull: ["$reportedByWeddingIds", []] }, [wid]],
            },
          },
        },
        { $set: { hidden: { $gte: [{ $size: "$reportedByWeddingIds" }, REPORTS_TO_HIDE] } } },
      ],
      { updatePipeline: true },
    )
      .select("_id")
      .lean();
    if (!reported) throw new ApiError("NOT_FOUND");
  } catch (err) {
    await release();
    throw err;
  }
}
