import "server-only";
import type { ClientSession, Types } from "mongoose";
import { connectDb, inTransaction } from "@/lib/db";
import { ApiError } from "@/lib/errors";
import { toObjectId } from "@/lib/ids";
import { User } from "@/modules/auth/model";
import { Event } from "@/modules/events/model";
import { FileRecord } from "@/modules/files/model";
import { attachReceipt, deleteReceiptFile, releaseReceipt } from "@/modules/files/service";
import {
  decodeCursor,
  encodeCursor,
  eventNames,
  linkEvent,
  linkVendor,
  searchIn,
  touchWedding,
  vendorNames,
} from "./links";
import { Expense, type ExpenseAttrs } from "./model";
import {
  CATEGORY_MESSAGE,
  type CreateExpenseInput,
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
  type ExpenseFilters,
  type ListExpensesQuery,
  RECEIPT_MESSAGE,
  type UpdateExpenseInput,
} from "./schema";
import type { ExpenseItem, ExpenseList, ExpenseSummary } from "./types";

// The expense log. Every function takes weddingId first and filters by it; a missing id and
// another wedding's id both answer 404.
//
// Logging: never write an amount, a name or a note anywhere. Ids and counts only.

export type ExpenseDoc = ExpenseAttrs & { _id: Types.ObjectId };

function assertCategory(category: string): asserts category is ExpenseCategory {
  if (!(EXPENSE_CATEGORIES as readonly string[]).includes(category)) {
    throw new ApiError("UNKNOWN_CATEGORY", CATEGORY_MESSAGE, {
      fields: { category: CATEGORY_MESSAGE },
    });
  }
}

/** Gives the file to an expense, or refuses with the same answer whatever is wrong with it. */
async function takeReceipt(wid: Types.ObjectId, fileId: string, session: ClientSession) {
  const id = toObjectId(fileId);
  if (!(await attachReceipt(wid, id, session))) {
    throw new ApiError("VALIDATION_FAILED", RECEIPT_MESSAGE, {
      fields: { receiptFileId: RECEIPT_MESSAGE },
    });
  }
  return id;
}

/** The database condition for the list's filters. IDs are real ObjectIds, for aggregate too. */
export function expenseMatch(wid: Types.ObjectId, f: ExpenseFilters): Record<string, unknown> {
  if (f.category) assertCategory(f.category);
  const date = { ...(f.from ? { $gte: f.from } : {}), ...(f.to ? { $lte: f.to } : {}) };
  return {
    weddingId: wid,
    ...(f.category ? { category: f.category } : {}),
    ...(f.eventId ? { eventId: toObjectId(f.eventId) } : {}),
    ...(f.vendorId ? { vendorId: toObjectId(f.vendorId) } : {}),
    ...(f.mode ? { mode: f.mode } : {}),
    ...(f.paidBy ? { paidBy: f.paidBy } : {}),
    ...(f.from || f.to ? { date } : {}),
    ...(f.q ? { $and: [searchIn(f.q, ["description", "paidBy", "note"])] } : {}),
  };
}

export async function toExpenseItems(
  wid: Types.ObjectId,
  docs: ExpenseDoc[],
): Promise<ExpenseItem[]> {
  const [users, events, vendors, files] = await Promise.all([
    User.find({ _id: { $in: [...new Set(docs.map((d) => String(d.createdBy)))] } })
      .select("name")
      .lean(),
    eventNames(
      wid,
      docs.map((d) => d.eventId),
    ),
    vendorNames(
      wid,
      docs.map((d) => d.vendorId),
    ),
    // This wedding's records only, and never the object key.
    FileRecord.find({
      weddingId: wid,
      _id: { $in: docs.flatMap((d) => (d.receiptFileId ? [d.receiptFileId] : [])) },
    })
      .select("originalName confirmedAt")
      .lean(),
  ]);
  const receipts = new Map(files.map((f) => [String(f._id), f]));
  const names = new Map(users.map((u) => [String(u._id), u.name]));
  return docs.map((d) => {
    const eventName = d.eventId ? events.get(String(d.eventId)) : undefined;
    const receipt = d.receiptFileId ? receipts.get(String(d.receiptFileId)) : undefined;
    const vendorName = (d.vendorId ? vendors.get(String(d.vendorId)) : undefined) ?? d.vendorName;
    return {
      id: String(d._id),
      amountPaise: d.amountPaise,
      date: d.date,
      category: d.category as ExpenseCategory,
      ...(d.description ? { description: d.description } : {}),
      ...(d.eventId ? { eventId: String(d.eventId) } : {}),
      ...(eventName ? { eventName } : {}),
      ...(d.vendorId ? { vendorId: String(d.vendorId) } : {}),
      // The vendor's own name while it exists, else the copy kept when it was deleted.
      ...(vendorName ? { vendorName } : {}),
      paidBy: d.paidBy,
      mode: d.mode as ExpenseItem["mode"],
      ...(d.note ? { note: d.note } : {}),
      hasReceipt: !!receipt,
      ...(receipt
        ? {
            receiptFileId: String(receipt._id),
            ...(receipt.originalName ? { receiptFileName: receipt.originalName } : {}),
            ...(receipt.confirmedAt
              ? { receiptUploadedAt: receipt.confirmedAt.toISOString() }
              : {}),
          }
        : {}),
      createdBy: {
        id: String(d.createdBy),
        name: names.get(String(d.createdBy)) ?? "Unknown",
      },
    };
  });
}

const itemOf = async (wid: Types.ObjectId, doc: ExpenseDoc) =>
  (await toExpenseItems(wid, [doc]))[0]!;

/** How many expenses match, and what they add up to. */
export async function tallyExpenses(
  match: Record<string, unknown>,
): Promise<{ totalPaise: number; count: number }> {
  const [row] = await Expense.aggregate<{ totalPaise: number; count: number }>([
    { $match: match },
    { $group: { _id: null, totalPaise: { $sum: "$amountPaise" }, count: { $sum: 1 } } },
  ]);
  return { totalPaise: row?.totalPaise ?? 0, count: row?.count ?? 0 };
}

export async function sumExpenses(match: Record<string, unknown>): Promise<number> {
  return (await tallyExpenses(match)).totalPaise;
}

/** A real "YYYY-MM-DD", the only kind of value an expense cursor can hold. */
function isCalendarDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const moment = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(moment.getTime()) && moment.toISOString().slice(0, 10) === value;
}

/** Newest first by the day it was paid, one page at a time. */
export async function listExpenses(
  weddingId: string,
  query: ListExpensesQuery,
): Promise<ExpenseList> {
  await connectDb();
  const wid = toObjectId(weddingId);
  const match = expenseMatch(wid, query);
  let pageMatch = match;
  if (query.cursor) {
    const { value, id } = decodeCursor(query.cursor, "string", isCalendarDay);
    const after = { $or: [{ date: { $lt: value } }, { date: value, _id: { $lt: id } }] };
    pageMatch = { ...match, $and: [...((match.$and as unknown[]) ?? []), after] };
  }
  const [{ totalPaise, count }, found] = await Promise.all([
    tallyExpenses(match),
    Expense.find(pageMatch)
      .sort({ date: -1, _id: -1 })
      .limit(query.limit + 1)
      .lean(),
  ]);
  const page = found.slice(0, query.limit);
  const last = page[page.length - 1];
  return {
    items: await toExpenseItems(wid, page),
    ...(found.length > query.limit && last
      ? { nextCursor: encodeCursor(last.date, last._id) }
      : {}),
    totalPaise,
    count,
  };
}

async function findExpense(wid: Types.ObjectId, id: string) {
  const doc = await Expense.findOne({ _id: toObjectId(id), weddingId: wid }).lean();
  if (!doc) throw new ApiError("NOT_FOUND");
  return doc;
}

export async function getExpense(weddingId: string, id: string): Promise<ExpenseItem> {
  await connectDb();
  const wid = toObjectId(weddingId);
  return itemOf(wid, await findExpense(wid, id));
}

export async function createExpense(
  weddingId: string,
  userId: string,
  input: CreateExpenseInput,
): Promise<ExpenseItem> {
  await connectDb();
  const wid = toObjectId(weddingId);
  assertCategory(input.category);
  const created = await inTransaction(async (session) => {
    await touchWedding(wid, session);
    const [doc] = await Expense.create(
      [
        {
          weddingId: wid,
          amountPaise: input.amountPaise,
          date: input.date,
          category: input.category as ExpenseCategory,
          paidBy: input.paidBy,
          mode: input.mode,
          ...(input.description ? { description: input.description } : {}),
          ...(input.note ? { note: input.note } : {}),
          ...(input.eventId ? { eventId: await linkEvent(wid, input.eventId, session) } : {}),
          ...(input.vendorId ? { vendorId: await linkVendor(wid, input.vendorId, session) } : {}),
          ...(input.receiptFileId
            ? { receiptFileId: await takeReceipt(wid, input.receiptFileId, session) }
            : {}),
          createdBy: toObjectId(userId),
        },
      ],
      { session },
    );
    return doc!;
  });
  return itemOf(wid, created.toObject());
}

export async function updateExpense(
  weddingId: string,
  id: string,
  input: UpdateExpenseInput,
): Promise<ExpenseItem> {
  await connectDb();
  const wid = toObjectId(weddingId);
  // A missing expense answers 404 before anything else is checked.
  const existing = await findExpense(wid, id);
  const expenseId = existing._id;
  // Sending back the vendor it already has changes nothing: no vendor write, no lost name copy.
  const vendorChanges =
    input.vendorId !== undefined &&
    (input.vendorId
      ? input.vendorId.toLowerCase() !== String(existing.vendorId ?? "")
      : !!existing.vendorId || !!existing.vendorName);
  // The receipt this change lets go of, set inside the save and deleted after it has committed.
  let released: Types.ObjectId | undefined;
  if (input.category !== undefined) assertCategory(input.category);

  const save = async (session?: ClientSession) => {
    // null clears an optional field.
    const set: Record<string, unknown> = {};
    const unset: Record<string, 1> = {};
    for (const [key, value] of Object.entries(input)) {
      if (key === "vendorId" && !vendorChanges) continue;
      if (value === null || value === "") unset[key] = 1;
      else if (value !== undefined) set[key] = value;
    }
    if (input.eventId && session) set.eventId = await linkEvent(wid, input.eventId, session);
    if (vendorChanges && session) {
      // A vendor is linked, changed or cleared: any name copy kept from a deleted vendor goes.
      if (input.vendorId) set.vendorId = await linkVendor(wid, input.vendorId, session);
      unset.vendorName = 1;
    }
    released = undefined;
    if (input.receiptFileId !== undefined && session) {
      const current = await Expense.findOne({ _id: expenseId, weddingId: wid })
        .select("receiptFileId")
        .session(session)
        .lean();
      if (!current) throw new ApiError("NOT_FOUND");
      // Stored ids read back in lower case; the one sent may not be.
      if (String(current.receiptFileId ?? "") === (input.receiptFileId?.toLowerCase() ?? "")) {
        delete set.receiptFileId; // the same photo again changes nothing
      } else {
        if (input.receiptFileId) {
          set.receiptFileId = await takeReceipt(wid, input.receiptFileId, session);
        }
        released = current.receiptFileId ?? undefined;
        if (released) await releaseReceipt(wid, released, session);
      }
    }
    const updated = await Expense.findOneAndUpdate(
      { _id: expenseId, weddingId: wid },
      {
        ...(Object.keys(set).length ? { $set: set } : {}),
        ...(Object.keys(unset).length ? { $unset: unset } : {}),
      },
      { returnDocument: "after", runValidators: true, ...(session ? { session } : {}) },
    ).lean();
    // Inside a transaction, so an expense deleted meanwhile aborts it.
    if (!updated) throw new ApiError("NOT_FOUND");
    return updated;
  };
  const needsTransaction = !!input.eventId || vendorChanges || input.receiptFileId !== undefined;
  const updated = needsTransaction ? await inTransaction(save) : await save();
  if (released) await deleteReceiptFile(wid, released);
  return itemOf(wid, updated);
}

export async function deleteExpense(weddingId: string, id: string): Promise<void> {
  await connectDb();
  const wid = toObjectId(weddingId);
  const released = await inTransaction(async (session) => {
    const deleted = await Expense.findOneAndDelete(
      { _id: toObjectId(id), weddingId: wid },
      { session },
    );
    if (!deleted) throw new ApiError("NOT_FOUND");
    const fileId = deleted.receiptFileId ?? undefined;
    if (fileId) await releaseReceipt(wid, fileId, session);
    return fileId;
  });
  if (released) await deleteReceiptFile(wid, released);
}

type Group<T> = { _id: T; totalPaise: number };

/** Total spent, and the totals by category, by event and by who paid. Largest first. */
export async function expenseSummary(weddingId: string): Promise<ExpenseSummary> {
  await connectDb();
  const wid = toObjectId(weddingId);
  const group = <T>(field: string) =>
    Expense.aggregate<Group<T>>([
      { $match: { weddingId: wid } },
      { $group: { _id: field, totalPaise: { $sum: "$amountPaise" } } },
      { $sort: { totalPaise: -1, _id: 1 } },
    ]);
  const [categories, events, payers, known, [tally]] = await Promise.all([
    group<ExpenseCategory>("$category"),
    group<Types.ObjectId | null>("$eventId"),
    group<string>("$paidBy"),
    Event.find({ weddingId: wid }).select("name").lean(),
    Expense.aggregate<{ count: number; lastDate: string }>([
      { $match: { weddingId: wid } },
      { $group: { _id: null, count: { $sum: 1 }, lastDate: { $max: "$date" } } },
    ]),
  ]);
  const names = new Map(known.map((e) => [String(e._id), e.name]));

  // "No event" is one line of its own. An id whose event is gone counts there too.
  const byEvent = new Map<string | null, number>();
  for (const row of events) {
    const id = row._id && names.has(String(row._id)) ? String(row._id) : null;
    byEvent.set(id, (byEvent.get(id) ?? 0) + row.totalPaise);
  }
  return {
    totalPaise: categories.reduce((sum, row) => sum + row.totalPaise, 0),
    count: tally?.count ?? 0,
    lastDate: tally?.lastDate ?? null,
    byCategory: categories.map((r) => ({ category: r._id, totalPaise: r.totalPaise })),
    byEvent: [...byEvent]
      .map(([eventId, totalPaise]) => ({
        eventId,
        name: eventId ? names.get(eventId)! : "No event",
        totalPaise,
      }))
      .sort((a, b) => b.totalPaise - a.totalPaise || a.name.localeCompare(b.name)),
    byPaidBy: payers.map((r) => ({ paidBy: r._id, totalPaise: r.totalPaise })),
  };
}

/** The names already used in "paid by", for suggestions while typing. */
export async function listPayers(weddingId: string): Promise<string[]> {
  await connectDb();
  const rows = await Expense.aggregate<{ _id: string }>([
    { $match: { weddingId: toObjectId(weddingId) } },
    { $group: { _id: "$paidBy" } },
  ]);
  return rows
    .map((r) => r._id)
    .sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }) || (a < b ? -1 : 1));
}
