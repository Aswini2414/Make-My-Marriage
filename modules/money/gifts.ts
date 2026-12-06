import "server-only";
import type { ClientSession, Types } from "mongoose";
import { connectDb, inTransaction } from "@/lib/db";
import { ApiError } from "@/lib/errors";
import { toObjectId } from "@/lib/ids";
import {
  decodeCursor,
  encodeCursor,
  eventNames,
  linkEvent,
  linkGuest,
  searchIn,
  touchWedding,
} from "./links";
import { Gift, type GiftAttrs } from "./model";
import {
  type CreateGiftInput,
  GIFT_EMPTY_MESSAGE,
  type GiftFilters,
  giftHasValue,
  type ListGiftsQuery,
  type UpdateGiftInput,
} from "./schema";
import type { GiftItem, GiftList, GiftSummary } from "./types";

// Gifts and cash received, with their return gifts. Every function takes weddingId first and
// filters by it; a missing id and another wedding's id both answer 404.
//
// Logging: never write an amount, a name or a note anywhere. Ids and counts only.

export type GiftDoc = GiftAttrs & { _id: Types.ObjectId; createdAt?: Date };

const emptyGift = () =>
  new ApiError("GIFT_EMPTY", GIFT_EMPTY_MESSAGE, { fields: { cashPaise: GIFT_EMPTY_MESSAGE } });

/** The database condition for the list's filters. IDs are real ObjectIds, for aggregate too. */
export function giftMatch(wid: Types.ObjectId, f: GiftFilters): Record<string, unknown> {
  return {
    weddingId: wid,
    ...(f.eventId ? { eventId: toObjectId(f.eventId) } : {}),
    ...(f.returnGiftDone === undefined ? {} : { returnGiftDone: f.returnGiftDone }),
    ...(f.q
      ? { $and: [searchIn(f.q, ["giverName", "itemDescription", "returnGift", "note"])] }
      : {}),
  };
}

export async function toGiftItems(wid: Types.ObjectId, docs: GiftDoc[]): Promise<GiftItem[]> {
  const events = await eventNames(
    wid,
    docs.map((d) => d.eventId),
  );
  return docs.map((d) => {
    const eventName = d.eventId ? events.get(String(d.eventId)) : undefined;
    return {
      id: String(d._id),
      giverName: d.giverName,
      ...(d.guestId ? { guestId: String(d.guestId) } : {}),
      ...(d.cashPaise ? { cashPaise: d.cashPaise } : {}),
      ...(d.itemDescription ? { itemDescription: d.itemDescription } : {}),
      ...(d.eventId ? { eventId: String(d.eventId) } : {}),
      ...(eventName ? { eventName } : {}),
      ...(d.returnGift ? { returnGift: d.returnGift } : {}),
      returnGiftDone: d.returnGiftDone,
      ...(d.note ? { note: d.note } : {}),
      createdAt: d.createdAt!.toISOString(),
    };
  });
}

const itemOf = async (wid: Types.ObjectId, doc: GiftDoc) => (await toGiftItems(wid, [doc]))[0]!;

export async function sumGiftCash(match: Record<string, unknown>): Promise<number> {
  const [row] = await Gift.aggregate<{ totalPaise: number }>([
    { $match: match },
    { $group: { _id: null, totalPaise: { $sum: "$cashPaise" } } },
  ]);
  return row?.totalPaise ?? 0;
}

/** Newest first by when it was recorded, one page at a time. */
export async function listGifts(weddingId: string, query: ListGiftsQuery): Promise<GiftList> {
  await connectDb();
  const wid = toObjectId(weddingId);
  const match = giftMatch(wid, query);
  let pageMatch = match;
  if (query.cursor) {
    const { value, id } = decodeCursor(query.cursor, "number");
    const at = new Date(value);
    const after = { $or: [{ createdAt: { $lt: at } }, { createdAt: at, _id: { $lt: id } }] };
    pageMatch = { ...match, $and: [...((match.$and as unknown[]) ?? []), after] };
  }
  const [totalCashPaise, found] = await Promise.all([
    sumGiftCash(match),
    Gift.find(pageMatch)
      .sort({ createdAt: -1, _id: -1 })
      .limit(query.limit + 1)
      .lean<GiftDoc[]>(),
  ]);
  const page = found.slice(0, query.limit);
  const last = page[page.length - 1];
  return {
    items: await toGiftItems(wid, page),
    ...(found.length > query.limit && last
      ? { nextCursor: encodeCursor(last.createdAt!.getTime(), last._id) }
      : {}),
    totalCashPaise,
  };
}

async function findGift(wid: Types.ObjectId, id: string) {
  const doc = await Gift.findOne({ _id: toObjectId(id), weddingId: wid }).lean<GiftDoc>();
  if (!doc) throw new ApiError("NOT_FOUND");
  return doc;
}

export async function getGift(weddingId: string, id: string): Promise<GiftItem> {
  await connectDb();
  const wid = toObjectId(weddingId);
  return itemOf(wid, await findGift(wid, id));
}

export async function createGift(
  weddingId: string,
  userId: string,
  input: CreateGiftInput,
): Promise<GiftItem> {
  await connectDb();
  const wid = toObjectId(weddingId);
  if (!giftHasValue(input)) throw emptyGift();
  const created = await inTransaction(async (session) => {
    await touchWedding(wid, session);
    const guest = input.guestId ? await linkGuest(wid, input.guestId, session) : undefined;
    const [doc] = await Gift.create(
      [
        {
          weddingId: wid,
          giverName: input.giverName ?? guest!.name,
          ...(guest ? { guestId: guest.id } : {}),
          ...(input.cashPaise ? { cashPaise: input.cashPaise } : {}),
          ...(input.itemDescription ? { itemDescription: input.itemDescription } : {}),
          ...(input.eventId ? { eventId: await linkEvent(wid, input.eventId, session) } : {}),
          ...(input.returnGift ? { returnGift: input.returnGift } : {}),
          returnGiftDone: input.returnGiftDone,
          ...(input.note ? { note: input.note } : {}),
          createdBy: toObjectId(userId),
        },
      ],
      { session },
    );
    return doc!;
  });
  return itemOf(wid, created.toObject() as GiftDoc);
}

/** Changes a gift, including its return gift and whether that is done. */
export async function updateGift(
  weddingId: string,
  id: string,
  input: UpdateGiftInput,
): Promise<GiftItem> {
  await connectDb();
  const wid = toObjectId(weddingId);
  // A missing gift answers 404 before anything else is checked.
  const existing = await findGift(wid, id);
  const merged = {
    cashPaise: input.cashPaise === undefined ? existing.cashPaise : input.cashPaise,
    itemDescription:
      input.itemDescription === undefined ? existing.itemDescription : input.itemDescription,
  };
  if (!giftHasValue(merged)) throw emptyGift();

  // The same rule as part of the write: two people each clearing the other half at the same
  // moment must not leave a gift with neither.
  const keeps: Record<string, unknown> = {};
  if (input.cashPaise === null && !input.itemDescription) keeps.itemDescription = { $exists: true };
  if (input.itemDescription === null && !input.cashPaise) keeps.cashPaise = { $exists: true };

  const linksGuest = !!input.guestId;
  const save = async (session?: ClientSession) => {
    // null clears an optional field.
    const set: Record<string, unknown> = {};
    const unset: Record<string, 1> = {};
    for (const [key, value] of Object.entries(input)) {
      if (value === null || value === "") unset[key] = 1;
      else if (value !== undefined) set[key] = value;
    }
    if (input.eventId && session) set.eventId = await linkEvent(wid, input.eventId, session);
    if (input.guestId && session) {
      const guest = await linkGuest(wid, input.guestId, session);
      set.guestId = guest.id;
      // Another guest is picked: the copy of the name follows, unless a name was sent too. The
      // current link is read here, inside the transaction, not taken from the read made before
      // it: a retry after another edit must compare with what is stored now.
      const current = await Gift.findOne({ _id: existing._id, weddingId: wid })
        .select("guestId")
        .session(session)
        .lean();
      if (!current) throw new ApiError("NOT_FOUND");
      if (!input.giverName && String(current.guestId ?? "") !== String(guest.id)) {
        set.giverName = guest.name;
      }
    }
    const updated = await Gift.findOneAndUpdate(
      { _id: existing._id, weddingId: wid, ...keeps },
      {
        ...(Object.keys(set).length ? { $set: set } : {}),
        ...(Object.keys(unset).length ? { $unset: unset } : {}),
      },
      { returnDocument: "after", runValidators: true, ...(session ? { session } : {}) },
    ).lean<GiftDoc>();
    if (updated) return updated;
    const still = await Gift.exists({ _id: existing._id, weddingId: wid }).session(session ?? null);
    throw still ? emptyGift() : new ApiError("NOT_FOUND");
  };
  const transaction = linksGuest || !!input.eventId;
  return itemOf(wid, transaction ? await inTransaction(save) : await save());
}

export async function deleteGift(weddingId: string, id: string): Promise<void> {
  await connectDb();
  const deleted = await Gift.findOneAndDelete({
    _id: toObjectId(id),
    weddingId: toObjectId(weddingId),
  });
  if (!deleted) throw new ApiError("NOT_FOUND");
}

export async function giftSummary(weddingId: string): Promise<GiftSummary> {
  await connectDb();
  const [row] = await Gift.aggregate<Omit<GiftSummary, "returnGiftsPending">>([
    { $match: { weddingId: toObjectId(weddingId) } },
    {
      $group: {
        _id: null,
        totalCashPaise: { $sum: "$cashPaise" },
        giftCount: { $sum: 1 },
        itemCount: {
          $sum: { $cond: [{ $gt: [{ $ifNull: ["$itemDescription", ""] }, ""] }, 1, 0] },
        },
        returnGiftsDone: { $sum: { $cond: ["$returnGiftDone", 1, 0] } },
      },
    },
  ]);
  const giftCount = row?.giftCount ?? 0;
  const returnGiftsDone = row?.returnGiftsDone ?? 0;
  return {
    totalCashPaise: row?.totalCashPaise ?? 0,
    giftCount,
    itemCount: row?.itemCount ?? 0,
    returnGiftsDone,
    returnGiftsPending: giftCount - returnGiftsDone,
  };
}
