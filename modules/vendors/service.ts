import "server-only";
import type { Types } from "mongoose";
import { connectDb, inTransaction } from "@/lib/db";
import { ApiError } from "@/lib/errors";
import { toObjectId } from "@/lib/ids";
import { HOUR, reserve } from "@/lib/rate-limit";
import { assertEventsBelong } from "@/modules/guests/service";
import { keepVendorNameOnExpenses } from "@/modules/money/dependents";
import { eventNames, searchIn, touchWedding } from "@/modules/money/links";
import { Expense } from "@/modules/money/model";
import type { ExpenseCategory, PaymentMode } from "@/modules/money/schema";
import { Vendor } from "./model";
import {
  type CreateVendorInput,
  isVendorCategory,
  MAX_VENDORS,
  type UpdateVendorInput,
  VENDOR_CATEGORIES,
  VENDOR_STATUSES,
  type VendorCategory,
  type VendorFilters,
} from "./schema";
import {
  assertRoom,
  assertShareable,
  linkToEntry,
  publishEntry,
  reconcileShare,
  releaseEntry,
  retryOnDuplicate,
  type VendorDoc,
} from "./share";
import type {
  StatusCounts,
  VendorDetail,
  VendorExpense,
  VendorItem,
  VendorList,
  VendorOptions,
  VendorSummary,
} from "./types";

// My vendors: the wedding's own list. Every function takes weddingId first and filters by it; a
// missing id and another wedding's id both answer 404. The directory side is in directory.ts.
//
// Logging: never write a name, a phone number, a link, a note or an amount anywhere. Ids and
// counts only.

export const SHARES_PER_HOUR = 20;
/** Publishing is limited per member, so one account cannot flood the directory. */
export const reserveShare = (userId: string) =>
  reserve(`vendor-share:${userId}`, SHARES_PER_HOUR, HOUR);

const CATEGORY_MESSAGE = "Choose one of the listed categories.";

export function assertCategory(category: string): asserts category is VendorCategory {
  if (!isVendorCategory(category)) {
    throw new ApiError("UNKNOWN_CATEGORY", CATEGORY_MESSAGE, {
      fields: { category: CATEGORY_MESSAGE },
    });
  }
}

/** The database condition for the list's filters. `withStatus: false` is for the status chips. */
export function vendorMatch(
  wid: Types.ObjectId,
  f: VendorFilters,
  withStatus = true,
): Record<string, unknown> {
  if (f.category) assertCategory(f.category);
  return {
    weddingId: wid,
    ...(f.category ? { category: f.category } : {}),
    ...(f.city ? { city: f.city } : {}),
    ...(withStatus && f.status ? { status: f.status } : {}),
    ...(f.q ? searchIn(f.q, ["name", "contactPerson", "city"]) : {}),
  };
}

/** What each vendor has been paid: the total of its expenses (docs: "Totals per vendor"). */
async function paidTotals(
  wid: Types.ObjectId,
  vendorIds: Types.ObjectId[],
): Promise<Map<string, number>> {
  if (vendorIds.length === 0) return new Map();
  const rows = await Expense.aggregate<{ _id: Types.ObjectId; paidPaise: number }>([
    { $match: { weddingId: wid, vendorId: { $in: vendorIds } } },
    { $group: { _id: "$vendorId", paidPaise: { $sum: "$amountPaise" } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r.paidPaise]));
}

export async function toVendorItems(wid: Types.ObjectId, docs: VendorDoc[]): Promise<VendorItem[]> {
  const sharedIds = docs.flatMap((d) =>
    d.sharedWithCommunity && d.sharedVendorId ? [d.sharedVendorId] : [],
  );
  const [paid, events, sharedByOthers] = await Promise.all([
    paidTotals(
      wid,
      docs.map((d) => d._id),
    ),
    eventNames(
      wid,
      docs.flatMap((d) => d.eventIds),
    ),
    // Only a yes or no: the entries that some other wedding also shares (never which wedding).
    sharedIds.length
      ? Vendor.distinct("sharedVendorId", {
          sharedVendorId: { $in: sharedIds },
          sharedWithCommunity: true,
          weddingId: { $ne: wid },
        })
      : Promise.resolve([]),
  ]);
  const others = new Set(sharedByOthers.map(String));
  return docs.map((d) => {
    const paidPaise = paid.get(String(d._id)) ?? 0;
    return {
      id: String(d._id),
      name: d.name,
      category: d.category as VendorCategory,
      city: d.city,
      ...(d.contactPerson ? { contactPerson: d.contactPerson } : {}),
      ...(d.phone ? { phone: d.phone } : {}),
      ...(d.email ? { email: d.email } : {}),
      ...(d.mapsLink ? { mapsLink: d.mapsLink } : {}),
      ...(d.websiteLink ? { websiteLink: d.websiteLink } : {}),
      status: d.status as VendorItem["status"],
      ...(d.quotePaise ? { quotePaise: d.quotePaise } : {}),
      ...(d.quoteNote ? { quoteNote: d.quoteNote } : {}),
      ...(d.notes ? { notes: d.notes } : {}),
      eventIds: d.eventIds.map(String),
      eventNames: d.eventIds.flatMap((id) => events.get(String(id)) ?? []),
      sharedWithCommunity: d.sharedWithCommunity,
      ...(d.sharedVendorId ? { sharedVendorId: String(d.sharedVendorId) } : {}),
      ...(d.sharedWithCommunity && d.sharedVendorId
        ? { otherCouplesShare: others.has(String(d.sharedVendorId)) }
        : {}),
      paidPaise,
      ...(d.quotePaise ? { leftToPayPaise: Math.max(0, d.quotePaise - paidPaise) } : {}),
    };
  });
}

export const vendorItem = async (wid: Types.ObjectId, doc: VendorDoc) =>
  (await toVendorItems(wid, [doc]))[0]!;

async function findVendor(wid: Types.ObjectId, id: string): Promise<VendorDoc> {
  const doc = await Vendor.findOne({ _id: toObjectId(id), weddingId: wid }).lean<VendorDoc>();
  if (!doc) throw new ApiError("NOT_FOUND");
  return doc;
}

/** The wedding's vendors by name, with what each has been paid, and the counts for the chips. */
export async function listVendors(weddingId: string, filters: VendorFilters): Promise<VendorList> {
  await connectDb();
  const wid = toObjectId(weddingId);
  const [docs, counted] = await Promise.all([
    Vendor.find(vendorMatch(wid, filters))
      .collation({ locale: "en", strength: 2 })
      .sort({ name: 1, _id: 1 })
      .lean<VendorDoc[]>(),
    Vendor.aggregate<{ _id: string; n: number }>([
      { $match: vendorMatch(wid, filters, false) },
      { $group: { _id: "$status", n: { $sum: 1 } } },
    ]),
  ]);
  const statusCounts = Object.fromEntries(VENDOR_STATUSES.map((s) => [s, 0])) as StatusCounts;
  for (const row of counted) statusCounts[row._id as keyof StatusCounts] = row.n;
  return { items: await toVendorItems(wid, docs), count: docs.length, statusCounts };
}

const EXPENSES_SHOWN = 100;

export async function getVendor(weddingId: string, id: string): Promise<VendorDetail> {
  await connectDb();
  const wid = toObjectId(weddingId);
  const doc = await findVendor(wid, id);
  const [item, expenses, expenseCount] = await Promise.all([
    vendorItem(wid, doc),
    Expense.find({ weddingId: wid, vendorId: doc._id })
      .sort({ date: -1, _id: -1 })
      .limit(EXPENSES_SHOWN)
      .lean(),
    Expense.countDocuments({ weddingId: wid, vendorId: doc._id }),
  ]);
  const names = await eventNames(
    wid,
    expenses.flatMap((e) => (e.eventId ? [e.eventId] : [])),
  );
  const linked: VendorExpense[] = expenses.map((e) => ({
    id: String(e._id),
    date: e.date,
    amountPaise: e.amountPaise,
    category: e.category as ExpenseCategory,
    ...(e.eventId && names.get(String(e.eventId))
      ? { eventName: names.get(String(e.eventId)) }
      : {}),
    ...(e.note ? { note: e.note } : {}),
    ...(e.description ? { description: e.description } : {}),
    paidBy: e.paidBy,
    mode: e.mode as PaymentMode,
  }));
  return { ...item, expenses: linked, expenseCount };
}

export async function createVendor(
  weddingId: string,
  userId: string,
  input: CreateVendorInput,
): Promise<VendorItem> {
  await connectDb();
  const wid = toObjectId(weddingId);
  const category = input.category;
  assertCategory(category);
  const share = input.sharedWithCommunity === true;
  if (share) assertShareable(input);
  const release = share ? await reserveShare(userId) : undefined;
  try {
    const created = await retryOnDuplicate(() =>
      inTransaction(async (session) => {
        // Writes to the wedding, so a vendor saved while the wedding is deleted is removed with
        // it, or the save answers 404.
        await touchWedding(wid, session);
        await assertRoom(wid, session);
        const events = await assertEventsBelong(wid, input.eventIds ?? [], session);
        const [doc] = await Vendor.create(
          [
            {
              weddingId: wid,
              name: input.name,
              category,
              city: input.city,
              ...(input.contactPerson ? { contactPerson: input.contactPerson } : {}),
              ...(input.phone ? { phone: input.phone } : {}),
              ...(input.email ? { email: input.email } : {}),
              ...(input.mapsLink ? { mapsLink: input.mapsLink } : {}),
              ...(input.websiteLink ? { websiteLink: input.websiteLink } : {}),
              status: input.status ?? "shortlisted",
              ...(input.quotePaise ? { quotePaise: input.quotePaise } : {}),
              ...(input.quoteNote ? { quoteNote: input.quoteNote } : {}),
              ...(input.notes ? { notes: input.notes } : {}),
              eventIds: events,
            },
          ],
          { session },
        );
        if (share) {
          const { entryId } = await publishEntry(wid, doc!, session);
          await linkToEntry(doc!._id, entryId, session);
        }
        return (await Vendor.findById(doc!._id).session(session).lean<VendorDoc>())!;
      }),
    );
    return await vendorItem(wid, created);
  } catch (err) {
    await release?.();
    throw err;
  }
}

export async function updateVendor(
  weddingId: string,
  userId: string,
  id: string,
  input: UpdateVendorInput,
): Promise<VendorItem> {
  await connectDb();
  const wid = toObjectId(weddingId);
  // A missing vendor answers 404 before anything else is checked.
  const existing = await findVendor(wid, id);
  if (input.category !== undefined) assertCategory(input.category);
  const release =
    input.sharedWithCommunity === true && !existing.sharedWithCommunity
      ? await reserveShare(userId)
      : undefined;
  try {
    const updated = await retryOnDuplicate(() =>
      inTransaction(async (session) => {
        // Read inside the transaction: a retry after another edit compares with what is stored now.
        const before = await Vendor.findOne({ _id: existing._id, weddingId: wid })
          .session(session)
          .lean<VendorDoc>();
        if (!before) throw new ApiError("NOT_FOUND");

        // null clears an optional field.
        const set: Record<string, unknown> = {};
        const unset: Record<string, 1> = {};
        for (const [key, value] of Object.entries(input)) {
          if (key === "sharedWithCommunity" || key === "eventIds") continue;
          if (value === null || value === "") unset[key] = 1;
          else if (value !== undefined) set[key] = value;
        }
        if (input.eventIds !== undefined) {
          set.eventIds = await assertEventsBelong(wid, input.eventIds, session);
        }
        const wantShared = input.sharedWithCommunity ?? before.sharedWithCommunity;
        if (wantShared) {
          // What the vendor will have after this edit.
          assertShareable({
            phone: "phone" in unset ? undefined : ((set.phone as string) ?? before.phone),
            mapsLink:
              "mapsLink" in unset ? undefined : ((set.mapsLink as string) ?? before.mapsLink),
          });
        }
        const changes = {
          ...(Object.keys(set).length ? { $set: set } : {}),
          ...(Object.keys(unset).length ? { $unset: unset } : {}),
        };
        const after = Object.keys(changes).length
          ? await Vendor.findOneAndUpdate({ _id: before._id, weddingId: wid }, changes, {
              returnDocument: "after",
              runValidators: true,
              session,
            }).lean<VendorDoc>()
          : before;
        if (!after) throw new ApiError("NOT_FOUND");
        await reconcileShare(wid, before, after, wantShared, session);
        return (await Vendor.findById(before._id).session(session).lean<VendorDoc>())!;
      }),
    );
    return await vendorItem(wid, updated);
  } catch (err) {
    await release?.();
    throw err;
  }
}

export async function deleteVendor(weddingId: string, id: string): Promise<void> {
  await connectDb();
  const wid = toObjectId(weddingId);
  const vendorId = toObjectId(id);
  await inTransaction(async (session) => {
    const vendor = await Vendor.findOneAndDelete(
      { _id: vendorId, weddingId: wid },
      { session },
    ).lean<VendorDoc>();
    if (!vendor) throw new ApiError("NOT_FOUND");
    // The money was spent, so the expenses stay, under the vendor's name.
    await keepVendorNameOnExpenses(wid, vendorId, vendor.name, session);
    if (vendor.sharedWithCommunity) {
      await releaseEntry(wid, vendor.sharedVendorId, { vendorId }, session);
    }
  });
}

/** Publishes one vendor's business details (POST /api/vendors/:id/share). */
export async function shareVendor(
  weddingId: string,
  userId: string,
  id: string,
): Promise<{ vendor: VendorItem; sharedVendorId: string; linkedExisting: boolean }> {
  await connectDb();
  const wid = toObjectId(weddingId);
  const existing = await findVendor(wid, id);
  assertShareable(existing);
  // Already published: nothing to do, and no place is used in the rate limit.
  if (existing.sharedWithCommunity && existing.sharedVendorId) {
    return {
      vendor: await vendorItem(wid, existing),
      sharedVendorId: String(existing.sharedVendorId),
      linkedExisting: false,
    };
  }
  const release = await reserveShare(userId);
  try {
    const done = await retryOnDuplicate(() =>
      inTransaction(async (session) => {
        const before = await Vendor.findOne({ _id: existing._id, weddingId: wid })
          .session(session)
          .lean<VendorDoc>();
        if (!before) throw new ApiError("NOT_FOUND");
        assertShareable(before);
        const { entryId, linkedExisting } = await publishEntry(wid, before, session);
        await linkToEntry(before._id, entryId, session);
        return {
          entryId,
          linkedExisting,
          vendor: (await Vendor.findById(before._id).session(session).lean<VendorDoc>())!,
        };
      }),
    );
    return {
      vendor: await vendorItem(wid, done.vendor),
      sharedVendorId: String(done.entryId),
      linkedExisting: done.linkedExisting,
    };
  } catch (err) {
    await release();
    throw err;
  }
}

/** Every vendor's id and name by name, for the Money page's Vendor field and filter. */
export async function vendorChoices(weddingId: string): Promise<{ id: string; name: string }[]> {
  await connectDb();
  const docs = await Vendor.find({ weddingId: toObjectId(weddingId) })
    .collation({ locale: "en", strength: 2 })
    .sort({ name: 1, _id: 1 })
    .limit(MAX_VENDORS)
    .select("name")
    .lean<{ _id: Types.ObjectId; name: string }[]>();
  return docs.map((d) => ({ id: String(d._id), name: d.name }));
}

export async function vendorSummary(weddingId: string): Promise<VendorSummary> {
  await connectDb();
  const wid = toObjectId(weddingId);
  const [[row], [paid]] = await Promise.all([
    Vendor.aggregate<Omit<VendorSummary, "totalPaidPaise">>([
      { $match: { weddingId: wid } },
      {
        $group: {
          _id: null,
          vendorCount: { $sum: 1 },
          bookedCount: { $sum: { $cond: [{ $eq: ["$status", "booked"] }, 1, 0] } },
          totalQuotesPaise: {
            $sum: {
              $cond: [
                { $and: [{ $ne: ["$status", "rejected"] }, { $gt: ["$quotePaise", 0] }] },
                "$quotePaise",
                0,
              ],
            },
          },
        },
      },
    ]),
    Expense.aggregate<{ totalPaidPaise: number }>([
      { $match: { weddingId: wid, vendorId: { $ne: null } } },
      { $group: { _id: null, totalPaidPaise: { $sum: "$amountPaise" } } },
    ]),
  ]);
  return {
    vendorCount: row?.vendorCount ?? 0,
    bookedCount: row?.bookedCount ?? 0,
    totalQuotesPaise: row?.totalQuotesPaise ?? 0,
    totalPaidPaise: paid?.totalPaidPaise ?? 0,
  };
}

/** The city most of this wedding's vendors are in (ties go alphabetically), for Find vendors. */
export async function topVendorCity(weddingId: string): Promise<string | undefined> {
  await connectDb();
  const [top] = await Vendor.aggregate<{ _id: string }>([
    { $match: { weddingId: toObjectId(weddingId) } },
    { $group: { _id: "$city", n: { $sum: 1 } } },
    { $sort: { n: -1, _id: 1 } },
    { $limit: 1 },
  ]);
  return top?._id;
}

/** The cities and categories this wedding's vendors use, for the filter dropdowns. */
export async function vendorOptions(weddingId: string): Promise<VendorOptions> {
  await connectDb();
  const wid = toObjectId(weddingId);
  const [cities, categories] = await Promise.all([
    Vendor.distinct("city", { weddingId: wid }),
    Vendor.distinct("category", { weddingId: wid }),
  ]);
  return {
    cities: (cities as string[]).sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" })),
    categories: VENDOR_CATEGORIES.filter((c) => (categories as string[]).includes(c)),
  };
}
