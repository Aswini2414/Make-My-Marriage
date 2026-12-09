import { inflateRawSync } from "node:zlib";
import ExcelJS from "exceljs";
import mongoose, { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DELETE as deleteEventRoute } from "@/app/api/events/[id]/route";
import { GET as impactRoute } from "@/app/api/events/[id]/delete-impact/route";
import {
  DELETE as deleteExpenseRoute,
  GET as getExpenseRoute,
  PATCH as patchExpenseRoute,
} from "@/app/api/expenses/[id]/route";
import { GET as exportExpensesRoute } from "@/app/api/expenses/export/route";
import { GET as payersRoute } from "@/app/api/expenses/payers/route";
import { GET as listExpensesRoute, POST as createExpenseRoute } from "@/app/api/expenses/route";
import { GET as expenseSummaryRoute } from "@/app/api/expenses/summary/route";
import {
  DELETE as deleteGiftRoute,
  GET as getGiftRoute,
  PATCH as patchGiftRoute,
} from "@/app/api/gifts/[id]/route";
import { GET as exportGiftsRoute } from "@/app/api/gifts/export/route";
import { GET as listGiftsRoute, POST as createGiftRoute } from "@/app/api/gifts/route";
import { GET as giftSummaryRoute } from "@/app/api/gifts/summary/route";
import { DELETE as deleteGuestRoute, GET as getGuestRoute } from "@/app/api/guests/[id]/route";
import { POST as bulkDeleteRoute } from "@/app/api/guests/bulk-delete/route";
import { GET as listGuestsRoute } from "@/app/api/guests/route";
import { DELETE as deleteWeddingRoute } from "@/app/api/wedding/route";
import { todayIST } from "@/lib/dates";
import { cleanSearchText } from "@/lib/text";
import { encryptToken, generateToken, hashToken } from "@/lib/tokens";
import { getDashboard, getMoneyTotals } from "@/modules/dashboard/service";
import { Event } from "@/modules/events/model";
import { parseGuestFilters } from "@/modules/guests/format";
import { Guest } from "@/modules/guests/model";
import { parseStatusFilters } from "@/modules/invitations/format";
import {
  DATE_FORMAT,
  HUGE_RUPEE_FORMAT,
  MAX_EXPORT_ROWS,
  RUPEE_FORMAT,
} from "@/modules/money/export";
import { Expense, Gift } from "@/modules/money/model";
import {
  createExpenseSchema,
  createGiftSchema,
  EXPENSE_CATEGORIES,
  giftHasValue,
  rupeeAmount,
} from "@/modules/money/schema";
import type { ExpenseItem, ExpenseList, GiftItem, GiftList } from "@/modules/money/types";
import { Vendor } from "@/modules/vendors/model";
import { Wedding } from "@/modules/weddings/model";
import { createMember, createUser, emptyDb, request, resetDb } from "../helpers";

beforeAll(resetDb);
beforeEach(emptyDb);
afterAll(() => mongoose.disconnect());

type Route = (req: never, ctx: never) => Promise<Response>;
type Options = Parameters<typeof request>[1];
const send = async (route: unknown, path: string, options: Options = {}, id?: string) =>
  (route as Route)(
    (await request(path, options)) as never,
    { params: Promise.resolve({ id }) } as never,
  );

async function errorOf(res: Response) {
  return (await res.json()).error as {
    code: string;
    message: string;
    fields?: Record<string, string>;
  };
}

/** A wedding with an Admin, two events and helpers. */
async function setup() {
  const admin = await createMember("admin");
  const weddingId = admin.weddingId;
  const userId = String(admin.user._id);
  const event = async (name: string, date = "2027-02-11") =>
    String(
      (
        await Event.create({
          weddingId,
          name,
          type: "Haldi",
          date,
          time: "10:00",
          venueName: "Home",
        })
      )._id,
    );
  const guest = async (name: string) => {
    const token = generateToken();
    return String(
      (
        await Guest.create({
          weddingId,
          name,
          eventIds: [],
          inviteTokenHash: hashToken(token),
          inviteTokenEnc: encryptToken(token),
        })
      )._id,
    );
  };
  return { weddingId, userId, event, guest };
}

const expenseBody = (extra: Record<string, unknown> = {}) => ({
  amountPaise: 4_500_000,
  date: "2027-01-20",
  category: "decoration",
  paidBy: "Ravi's father",
  mode: "upi",
  ...extra,
});

const addExpense = (userId: string, body: unknown) =>
  send(createExpenseRoute, "/api/expenses", { method: "POST", userId, body });
async function expense(userId: string, extra: Record<string, unknown> = {}) {
  const res = await addExpense(userId, expenseBody(extra));
  expect(res.status).toBe(201);
  return (await res.json()).expense as ExpenseItem;
}
const patchExpense = (userId: string, id: string, body: unknown) =>
  send(patchExpenseRoute, `/api/expenses/${id}`, { method: "PATCH", userId, body }, id);
async function expenses(userId: string, query = "") {
  const res = await send(listExpensesRoute, `/api/expenses${query}`, { userId });
  expect(res.status).toBe(200);
  return (await res.json()) as ExpenseList;
}

const addGift = (userId: string, body: unknown) =>
  send(createGiftRoute, "/api/gifts", { method: "POST", userId, body });
async function gift(userId: string, body: Record<string, unknown>) {
  const res = await addGift(userId, body);
  expect(res.status).toBe(201);
  return (await res.json()).gift as GiftItem;
}
const patchGift = (userId: string, id: string, body: unknown) =>
  send(patchGiftRoute, `/api/gifts/${id}`, { method: "PATCH", userId, body }, id);
async function gifts(userId: string, query = "") {
  const res = await send(listGiftsRoute, `/api/gifts${query}`, { userId });
  expect(res.status).toBe(200);
  return (await res.json()) as GiftList;
}
const read = async <T>(route: unknown, path: string, userId: string) => {
  const res = await send(route, path, { userId });
  expect(res.status).toBe(200);
  return (await res.json()) as T;
};

describe("amounts and schemas", () => {
  it("turns typed rupees into exact paise, and refuses what isn't an amount", () => {
    const ok: [string, number][] = [
      ["80,000", 8_000_000],
      ["0.01", 1],
      ["0.29", 29],
      ["19.99", 1_999],
      ["₹ 1,00,000.5", 10_000_050],
      ["1000000000", 100_000_000_000],
    ];
    for (const [text, paise] of ok) expect(rupeeAmount.parse(text)).toBe(paise);
    for (const bad of ["0", "-5", "1.005", "abc", "", "1000000000.01", "1e3"]) {
      expect(rupeeAmount.safeParse(bad).success, bad).toBe(false);
    }
  });

  it("takes whole paise from 1 to ₹100 crore, never rounding", () => {
    for (const good of [1, 100_000_000_000]) {
      expect(createExpenseSchema.safeParse(expenseBody({ amountPaise: good })).success).toBe(true);
    }
    for (const bad of [0, -1, 10.5, 100_000_000_001, "100", NaN, null]) {
      expect(createExpenseSchema.safeParse(expenseBody({ amountPaise: bad })).success).toBe(false);
      if (bad !== null) {
        expect(createGiftSchema.safeParse({ giverName: "A", cashPaise: bad }).success).toBe(false);
      }
    }
  });

  it("knows when a gift has something in it", () => {
    expect(giftHasValue({ cashPaise: 1 })).toBe(true);
    expect(giftHasValue({ itemDescription: "Lamp" })).toBe(true);
    expect(giftHasValue({ itemDescription: "  " })).toBe(false);
    expect(giftHasValue({})).toBe(false);
  });
});

describe("expenses", () => {
  it("creates, reads, updates and deletes one", async () => {
    const s = await setup();
    const haldi = await s.event("Haldi");
    const made = await expense(s.userId, {
      eventId: haldi,
      description: "  Stage flowers advance ",
      note: "Balance due\non the day",
      receiptKey: "weddings/x/receipts/a.jpg",
    });
    expect(made).toEqual({
      id: made.id,
      amountPaise: 4_500_000,
      date: "2027-01-20",
      category: "decoration",
      description: "Stage flowers advance",
      eventId: haldi,
      eventName: "Haldi",
      paidBy: "Ravi's father",
      mode: "upi",
      note: "Balance due\non the day",
      hasReceipt: false,
      createdBy: { id: s.userId, name: "admin" },
    });
    // An object key sent by a client is not a field: it is dropped.
    expect(await Expense.findById(made.id).lean()).not.toHaveProperty("receiptKey");

    const res = await send(getExpenseRoute, "/api/expenses/x", { userId: s.userId }, made.id);
    expect((await res.json()).expense).toEqual(made);

    const changed = await patchExpense(s.userId, made.id, {
      amountPaise: 5_000_000,
      eventId: null,
      note: "",
      description: null,
      mode: "cash",
    });
    expect(changed.status).toBe(200);
    const after = (await changed.json()).expense as ExpenseItem;
    expect(after).toMatchObject({ amountPaise: 5_000_000, mode: "cash" });
    expect(after).not.toHaveProperty("eventId");
    expect(after).not.toHaveProperty("note");
    expect(after).not.toHaveProperty("description");

    const gone = await send(
      deleteExpenseRoute,
      "/api/expenses/x",
      { method: "DELETE", userId: s.userId },
      made.id,
    );
    expect(gone.status).toBe(204);
    expect(await Expense.countDocuments()).toBe(0);
  });

  it("refuses bad input with a field for each problem", async () => {
    const s = await setup();
    const cases: [Record<string, unknown>, string][] = [
      [{ amountPaise: 0 }, "amountPaise"],
      [{ amountPaise: -100 }, "amountPaise"],
      [{ amountPaise: 100.5 }, "amountPaise"],
      [{ date: "2027-02-30" }, "date"],
      [{ date: "1899-01-01" }, "date"],
      [{ paidBy: "  " }, "paidBy"],
      [{ mode: "cheque" }, "mode"],
      [{ description: "x".repeat(201) }, "description"],
      [{ note: "x".repeat(501) }, "note"],
      [{ eventId: "nope" }, "eventId"],
      [{ eventId: String(new Types.ObjectId()) }, "eventId"],
    ];
    for (const [extra, field] of cases) {
      const res = await addExpense(s.userId, expenseBody(extra));
      expect(res.status, JSON.stringify(extra)).toBe(400);
      expect((await errorOf(res)).fields, JSON.stringify(extra)).toHaveProperty(field);
    }
    const unknown = await addExpense(s.userId, expenseBody({ category: "fireworks" }));
    expect(unknown.status).toBe(400);
    expect((await errorOf(unknown)).code).toBe("UNKNOWN_CATEGORY");
    const filtered = await send(listExpensesRoute, "/api/expenses?category=fireworks", {
      userId: s.userId,
    });
    expect((await errorOf(filtered)).code).toBe("UNKNOWN_CATEGORY");
    expect(await Expense.countDocuments()).toBe(0);

    const one = await expense(s.userId);
    for (const body of [{}, { amountPaise: null }, { paidBy: null }]) {
      expect((await patchExpense(s.userId, one.id, body)).status).toBe(400);
    }
    expect((await patchExpense(s.userId, one.id, { category: "x" })).status).toBe(400);
  });

  it("accepts every listed category", async () => {
    const s = await setup();
    for (const category of EXPENSE_CATEGORIES) await expense(s.userId, { category });
    expect((await expenses(s.userId)).items).toHaveLength(EXPENSE_CATEGORIES.length);
  });

  it("links a vendor of this wedding, refuses any other, and clears it with null", async () => {
    const s = await setup();
    const other = await setup();
    const mine = await Vendor.create({
      weddingId: s.weddingId,
      name: "Lens",
      category: "photography",
      city: "Hyderabad",
    });
    const theirs = await Vendor.create({
      weddingId: other.weddingId,
      name: "Theirs",
      category: "photography",
      city: "Hyderabad",
    });
    const stranger = String(new Types.ObjectId());
    for (const vendorId of [String(theirs._id), stranger]) {
      const res = await addExpense(s.userId, expenseBody({ vendorId }));
      expect(res.status).toBe(400);
      expect((await errorOf(res)).fields).toHaveProperty("vendorId");
    }
    const linked = await expense(s.userId, { vendorId: String(mine._id) });
    expect(linked.vendorName).toBe("Lens");
    expect((await expenses(s.userId, `?vendorId=${mine._id}`)).items).toHaveLength(1);
    expect((await patchExpense(s.userId, linked.id, { vendorId: stranger })).status).toBe(400);
    expect((await patchExpense(s.userId, linked.id, { vendorId: null })).status).toBe(200);
    expect((await expenses(s.userId, `?vendorId=${mine._id}`)).items).toHaveLength(0);
  });

  it("filters and searches, with the total of the whole filter", async () => {
    const s = await setup();
    const haldi = await s.event("Haldi");
    await expense(s.userId, {
      amountPaise: 100,
      date: "2027-01-01",
      category: "catering",
      mode: "cash",
      paidBy: "Anil",
      eventId: haldi,
      description: "Sweets (advance)",
    });
    await expense(s.userId, {
      amountPaise: 200,
      date: "2027-01-15",
      category: "catering",
      mode: "upi",
      paidBy: "anil",
      note: "Final SWEETS bill",
    });
    await expense(s.userId, {
      amountPaise: 400,
      date: "2027-02-01",
      category: "travel",
      mode: "card",
      paidBy: "Sita",
    });
    const amounts = async (query: string) => {
      const list = await expenses(s.userId, query);
      expect(list.totalPaise).toBe(list.items.reduce((n, e) => n + e.amountPaise, 0));
      return list.items.map((e) => e.amountPaise);
    };
    expect(await amounts("")).toEqual([400, 200, 100]);
    expect(await amounts("?category=catering")).toEqual([200, 100]);
    expect(await amounts(`?eventId=${haldi}`)).toEqual([100]);
    expect(await amounts("?mode=card")).toEqual([400]);
    expect(await amounts("?paidBy=Anil")).toEqual([100]);
    expect(await amounts("?from=2027-01-15&to=2027-02-01")).toEqual([400, 200]);
    expect(await amounts("?to=2027-01-14")).toEqual([100]);
    expect(await amounts("?q=sweets")).toEqual([200, 100]);
    expect(await amounts("?q=sita")).toEqual([400]);
    expect(await amounts("?q=(advance)")).toEqual([100]);
    expect(await amounts("?q=.*")).toEqual([]);
    expect(await amounts("?category=catering&mode=upi&q=final")).toEqual([200]);
    expect(await amounts("?category=&eventId=&q=")).toEqual([400, 200, 100]);
  });

  it("pages newest first by cursor, without repeating or skipping rows of one day", async () => {
    const s = await setup();
    for (let i = 1; i <= 7; i++) {
      await expense(s.userId, { amountPaise: i, date: i <= 5 ? "2027-01-10" : "2027-01-11" });
    }
    const seen: number[] = [];
    let cursor: string | undefined;
    do {
      const page = await expenses(
        s.userId,
        `?limit=2&q=father${cursor ? `&cursor=${cursor}` : ""}`,
      );
      expect(page.totalPaise).toBe(28);
      // The count is for the filters, not for the page.
      expect(page.count).toBe(7);
      seen.push(...page.items.map((e) => e.amountPaise));
      cursor = page.nextCursor;
    } while (cursor);
    expect(seen).toEqual([7, 6, 5, 4, 3, 2, 1]);
    const bad = await send(listExpensesRoute, "/api/expenses?cursor=rubbish", {
      userId: s.userId,
    });
    expect((await errorOf(bad)).fields).toHaveProperty("cursor");
    for (const limit of ["0", "101", "x"]) {
      const res = await send(listExpensesRoute, `/api/expenses?limit=${limit}`, {
        userId: s.userId,
      });
      expect(res.status).toBe(400);
    }
  });

  it("sums by category, event and payer, with 'No event' as its own line", async () => {
    const s = await setup();
    const haldi = await s.event("Haldi");
    const reception = await s.event("Reception", "2027-02-15");
    await expense(s.userId, { amountPaise: 100, category: "travel", paidBy: "A", eventId: haldi });
    await expense(s.userId, {
      amountPaise: 900,
      category: "venue",
      eventId: reception,
      paidBy: "B",
    });
    await expense(s.userId, { amountPaise: 300, category: "venue", paidBy: "A" });
    await expense(s.userId, { amountPaise: 50, category: "travel", paidBy: "A" });
    expect(await read(expenseSummaryRoute, "/api/expenses/summary", s.userId)).toEqual({
      totalPaise: 1350,
      count: 4,
      lastDate: "2027-01-20",
      byCategory: [
        { category: "venue", totalPaise: 1200 },
        { category: "travel", totalPaise: 150 },
      ],
      byEvent: [
        { eventId: reception, name: "Reception", totalPaise: 900 },
        { eventId: null, name: "No event", totalPaise: 350 },
        { eventId: haldi, name: "Haldi", totalPaise: 100 },
      ],
      byPaidBy: [
        { paidBy: "B", totalPaise: 900 },
        { paidBy: "A", totalPaise: 450 },
      ],
    });
  });

  it("counts expenses and reports the newest date, for this wedding only", async () => {
    const s = await setup();
    await expense(s.userId, { date: "2027-01-05" });
    await expense(s.userId, { date: "2027-03-09" });
    await expense(s.userId, { date: "2027-02-01" });
    expect(await read(expenseSummaryRoute, "/api/expenses/summary", s.userId)).toMatchObject({
      count: 3,
      lastDate: "2027-03-09",
    });
  });

  it("answers zeros for a wedding with nothing spent", async () => {
    const s = await setup();
    expect(await read(expenseSummaryRoute, "/api/expenses/summary", s.userId)).toEqual({
      totalPaise: 0,
      count: 0,
      lastDate: null,
      byCategory: [],
      byEvent: [],
      byPaidBy: [],
    });
    expect(await expenses(s.userId)).toEqual({ items: [], totalPaise: 0, count: 0 });
    expect(await read(giftSummaryRoute, "/api/gifts/summary", s.userId)).toEqual({
      totalCashPaise: 0,
      giftCount: 0,
      itemCount: 0,
      returnGiftsDone: 0,
      returnGiftsPending: 0,
    });
  });

  it("suggests the payers already used, once each, ignoring case in the order", async () => {
    const s = await setup();
    for (const paidBy of ["sita", "Anil", " Anil ", "Bala"]) await expense(s.userId, { paidBy });
    expect(await read(payersRoute, "/api/expenses/payers", s.userId)).toEqual({
      items: ["Anil", "Bala", "sita"],
    });
  });
});

describe("gifts", () => {
  it("records cash, an item or both, and refuses neither", async () => {
    const s = await setup();
    const haldi = await s.event("Haldi");
    const cash = await gift(s.userId, { giverName: "Lakshmi Rao", cashPaise: 1_100_100 });
    expect(cash).toMatchObject({ cashPaise: 1_100_100, returnGiftDone: false });
    expect(cash).not.toHaveProperty("itemDescription");
    await gift(s.userId, { giverName: "B", itemDescription: "Silver lamps", eventId: haldi });
    await gift(s.userId, { giverName: "C", cashPaise: 5, itemDescription: "Saree" });
    for (const body of [
      { giverName: "D" },
      { giverName: "D", itemDescription: "   " },
      { giverName: "D", cashPaise: null, itemDescription: "" },
    ]) {
      const res = await addGift(s.userId, body);
      expect(res.status).toBe(400);
      expect((await errorOf(res)).code).toBe("GIFT_EMPTY");
    }
    for (const body of [
      { cashPaise: 5 },
      { giverName: "D", cashPaise: 0 },
      { giverName: "D", cashPaise: -5 },
      { giverName: "D", cashPaise: 1.5 },
      { giverName: "x".repeat(101), cashPaise: 5 },
    ]) {
      expect((await addGift(s.userId, body)).status, JSON.stringify(body)).toBe(400);
    }
    expect(await Gift.countDocuments()).toBe(3);
  });

  it("copies a picked guest's name, and keeps the copy", async () => {
    const s = await setup();
    const lakshmi = await s.guest("Lakshmi Rao");
    const sita = await s.guest("Sita Devi");
    const picked = await gift(s.userId, { guestId: lakshmi, cashPaise: 100 });
    expect(picked).toMatchObject({ giverName: "Lakshmi Rao", guestId: lakshmi });
    const typed = await gift(s.userId, { guestId: lakshmi, giverName: "The Raos", cashPaise: 1 });
    expect(typed.giverName).toBe("The Raos");

    await Guest.updateOne({ _id: lakshmi }, { name: "Renamed" });
    // Sending the same guest again leaves the name alone.
    let res = await patchGift(s.userId, typed.id, { guestId: lakshmi });
    expect((await res.json()).gift.giverName).toBe("The Raos");
    res = await patchGift(s.userId, typed.id, { guestId: sita });
    expect((await res.json()).gift).toMatchObject({ giverName: "Sita Devi", guestId: sita });
    res = await patchGift(s.userId, typed.id, { guestId: null });
    const unlinked = (await res.json()).gift;
    expect(unlinked.giverName).toBe("Sita Devi");
    expect(unlinked).not.toHaveProperty("guestId");

    const missing = await addGift(s.userId, {
      guestId: String(new Types.ObjectId()),
      cashPaise: 1,
    });
    expect((await errorOf(missing)).fields).toHaveProperty("guestId");
  });

  it("runs the return gift flow", async () => {
    const s = await setup();
    const one = await gift(s.userId, { giverName: "A", cashPaise: 100 });
    await gift(s.userId, { giverName: "B", itemDescription: "Lamp", returnGift: "Dry fruit box" });
    let res = await patchGift(s.userId, one.id, { returnGift: "Silk saree" });
    expect((await res.json()).gift).toMatchObject({
      returnGift: "Silk saree",
      returnGiftDone: false,
    });
    res = await patchGift(s.userId, one.id, { returnGiftDone: true });
    expect((await res.json()).gift).toMatchObject({
      returnGift: "Silk saree",
      returnGiftDone: true,
      cashPaise: 100,
    });
    expect((await gifts(s.userId, "?returnGiftDone=true")).items.map((g) => g.giverName)).toEqual([
      "A",
    ]);
    expect((await gifts(s.userId, "?returnGiftDone=false")).items.map((g) => g.giverName)).toEqual([
      "B",
    ]);
    expect(await read(giftSummaryRoute, "/api/gifts/summary", s.userId)).toEqual({
      totalCashPaise: 100,
      giftCount: 2,
      itemCount: 1,
      returnGiftsDone: 1,
      returnGiftsPending: 1,
    });
    res = await patchGift(s.userId, one.id, { returnGiftDone: false, returnGift: null });
    const undone = (await res.json()).gift;
    expect(undone.returnGiftDone).toBe(false);
    expect(undone).not.toHaveProperty("returnGift");
  });

  it("never lets an update empty a gift, even two at once", async () => {
    const s = await setup();
    const cashOnly = await gift(s.userId, { giverName: "A", cashPaise: 100 });
    const res = await patchGift(s.userId, cashOnly.id, { cashPaise: null });
    expect((await errorOf(res)).code).toBe("GIFT_EMPTY");
    const swapped = await patchGift(s.userId, cashOnly.id, {
      cashPaise: null,
      itemDescription: "Lamp",
    });
    expect(swapped.status).toBe(200);

    for (let i = 0; i < 8; i++) {
      const both = await gift(s.userId, { giverName: "B", cashPaise: 1, itemDescription: "x" });
      const answers = await Promise.all([
        patchGift(s.userId, both.id, { cashPaise: null }),
        patchGift(s.userId, both.id, { itemDescription: null }),
      ]);
      expect(answers.map((a) => a.status).sort()).toEqual([200, 400]);
      expect(giftHasValue((await Gift.findById(both.id).lean())!)).toBe(true);
    }
  });

  it("filters, searches and pages, with the cash of the whole filter", async () => {
    const s = await setup();
    const haldi = await s.event("Haldi");
    await gift(s.userId, { giverName: "Anil", cashPaise: 100, eventId: haldi });
    await gift(s.userId, { giverName: "Bala", itemDescription: "Brass lamp" });
    await gift(s.userId, { giverName: "Chitra", cashPaise: 300, returnGift: "Saree" });
    await gift(s.userId, { giverName: "Devi", cashPaise: 600, note: "lamp too" });
    // Two recorded in the same millisecond still page cleanly.
    const when = new Date("2025-01-01T00:00:00Z");
    await Gift.collection.updateMany(
      { giverName: { $in: ["Anil", "Bala"] } },
      { $set: { createdAt: when } },
    );
    const names = async (query: string) =>
      (await gifts(s.userId, query)).items.map((g) => g.giverName);
    expect((await names("")).slice(0, 2)).toEqual(["Devi", "Chitra"]);
    expect(await names(`?eventId=${haldi}`)).toEqual(["Anil"]);
    expect((await names("?q=lamp")).sort()).toEqual(["Bala", "Devi"]);
    expect(await names("?q=saree")).toEqual(["Chitra"]);
    expect(await names("?q=anil")).toEqual(["Anil"]);

    const seen: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await gifts(s.userId, `?limit=1${cursor ? `&cursor=${cursor}` : ""}`);
      expect(page.totalCashPaise).toBe(1000);
      seen.push(...page.items.map((g) => g.giverName));
      cursor = page.nextCursor;
    } while (cursor);
    expect(seen).toEqual(["Devi", "Chitra", "Bala", "Anil"]);
    const bad = await send(listGiftsRoute, "/api/gifts?returnGiftDone=yes", { userId: s.userId });
    expect(bad.status).toBe(400);
  });

  it("reads and deletes one", async () => {
    const s = await setup();
    const one = await gift(s.userId, { giverName: "A", cashPaise: 1 });
    const got = await send(getGiftRoute, "/api/gifts/x", { userId: s.userId }, one.id);
    expect((await got.json()).gift).toEqual(one);
    const gone = await send(
      deleteGiftRoute,
      "/api/gifts/x",
      { method: "DELETE", userId: s.userId },
      one.id,
    );
    expect(gone.status).toBe(204);
    const again = await send(getGiftRoute, "/api/gifts/x", { userId: s.userId }, one.id);
    expect(again.status).toBe(404);
  });
});

describe("permissions", () => {
  async function everyRoute() {
    const s = await setup();
    const e = await expense(s.userId);
    const g = await gift(s.userId, { giverName: "A", cashPaise: 1 });
    const lists: [unknown, string][] = [
      [listExpensesRoute, "/api/expenses"],
      [expenseSummaryRoute, "/api/expenses/summary"],
      [payersRoute, "/api/expenses/payers"],
      [exportExpensesRoute, "/api/expenses/export"],
      [listGiftsRoute, "/api/gifts"],
      [giftSummaryRoute, "/api/gifts/summary"],
      [exportGiftsRoute, "/api/gifts/export"],
    ];
    const one: [unknown, string, string, string, unknown?][] = [
      [getExpenseRoute, "GET", "/api/expenses/x", e.id],
      [patchExpenseRoute, "PATCH", "/api/expenses/x", e.id, { note: "theirs" }],
      [deleteExpenseRoute, "DELETE", "/api/expenses/x", e.id],
      [getGiftRoute, "GET", "/api/gifts/x", g.id],
      [patchGiftRoute, "PATCH", "/api/gifts/x", g.id, { note: "theirs" }],
      [deleteGiftRoute, "DELETE", "/api/gifts/x", g.id],
    ];
    const writes: [unknown, string, unknown][] = [
      [createExpenseRoute, "/api/expenses", expenseBody()],
      [createGiftRoute, "/api/gifts", { giverName: "B", cashPaise: 1 }],
    ];
    return { s, e, g, lists, one, writes };
  }

  it("needs a session and a wedding on every route", async () => {
    const { lists, one, writes } = await everyRoute();
    const loner = String((await createUser("loner", "loner@example.com"))._id);
    const calls = [
      ...lists.map(([r, path]) => [r, path, "GET", undefined, undefined] as const),
      ...one.map(([r, method, path, id, body]) => [r, path, method, id, body] as const),
      ...writes.map(([r, path, body]) => [r, path, "POST", undefined, body] as const),
    ];
    for (const [route, path, method, id, body] of calls) {
      const none = await send(route, path, { method, body }, id);
      expect(none.status, `${method} ${path}`).toBe(401);
      const outside = await send(route, path, { method, body, userId: loner }, id);
      expect((await errorOf(outside)).code, `${method} ${path}`).toBe("NO_WORKSPACE");
    }
  });

  it("lets a Manager do everything", async () => {
    const { s, lists, one, writes } = await everyRoute();
    const manager = String((await createMember("manager", undefined, s.weddingId)).user._id);
    for (const [route, path] of lists) {
      expect((await send(route, path, { userId: manager })).status, path).toBe(200);
    }
    for (const [route, path, body] of writes) {
      expect((await send(route, path, { method: "POST", body, userId: manager })).status).toBe(201);
    }
    for (const [route, method, path, id, body] of one) {
      const res = await send(route, path, { method, body, userId: manager }, id);
      expect(res.status, `${method} ${path}`).toBeLessThan(300);
    }
  });

  it("hides another wedding's money completely", async () => {
    const { s, e, g, lists, one } = await everyRoute();
    const haldi = await s.event("Haldi");
    const guest = await s.guest("Ours");
    const other = String((await createMember("admin")).user._id);
    for (const [route, method, path, id, body] of one) {
      const res = await send(route, path, { method, body, userId: other }, id);
      expect(res.status, `${method} ${path}`).toBe(404);
    }
    const bad = await send(getExpenseRoute, "/api/expenses/x", { userId: other }, "nonsense");
    expect(bad.status).toBe(404);
    expect((await Expense.findById(e.id).lean())!.note).toBeUndefined();
    expect(await Gift.exists({ _id: g.id })).toBeTruthy();

    expect(await expenses(other)).toEqual({ items: [], totalPaise: 0, count: 0 });
    expect(await gifts(other)).toEqual({ items: [], totalCashPaise: 0, count: 0 });
    expect(await read(payersRoute, "/api/expenses/payers", other)).toEqual({ items: [] });
    expect(await read(expenseSummaryRoute, "/api/expenses/summary", other)).toMatchObject({
      totalPaise: 0,
      count: 0,
      lastDate: null,
    });
    for (const [route, path] of lists.filter(([, p]) => p.endsWith("export"))) {
      const rows = await sheetOf(await send(route, path, { userId: other }));
      expect(rows.rowCount).toBe(2); // headers and an empty total
    }
    // Our event and guest can't be linked from their wedding.
    const linked = await addExpense(other, expenseBody({ eventId: haldi }));
    expect((await errorOf(linked)).fields).toHaveProperty("eventId");
    const picked = await addGift(other, { guestId: guest, cashPaise: 1 });
    expect((await errorOf(picked)).fields).toHaveProperty("guestId");
  });

  it("refuses writes from another site", async () => {
    const { s, writes } = await everyRoute();
    for (const [route, path, body] of writes) {
      const res = await send(route, path, {
        method: "POST",
        body,
        userId: s.userId,
        origin: "https://evil.example",
      });
      expect((await errorOf(res)).code).toBe("FORBIDDEN_ORIGIN");
    }
  });
});

describe("deleting what money points at", () => {
  it("keeps expenses and gifts when their event goes, and counts them first", async () => {
    const s = await setup();
    const haldi = await s.event("Haldi");
    const other = await s.event("Reception");
    const e = await expense(s.userId, { eventId: haldi });
    await expense(s.userId, { eventId: haldi });
    const kept = await expense(s.userId, { eventId: other });
    const g = await gift(s.userId, { giverName: "A", cashPaise: 7, eventId: haldi });

    const impact = await send(
      impactRoute,
      "/api/events/x/delete-impact",
      { userId: s.userId },
      haldi,
    );
    expect(await impact.json()).toMatchObject({ expenses: 2, gifts: 1 });
    const res = await send(
      deleteEventRoute,
      "/api/events/x",
      { method: "DELETE", userId: s.userId },
      haldi,
    );
    expect(res.status).toBe(204);
    expect(await Expense.countDocuments()).toBe(3);
    expect((await Expense.findById(e.id).lean())!.eventId).toBeUndefined();
    expect(String((await Expense.findById(kept.id).lean())!.eventId)).toBe(other);
    expect(await Gift.findById(g.id).lean()).toMatchObject({ cashPaise: 7 });
    expect((await Gift.findById(g.id).lean())!.eventId).toBeUndefined();
  });

  it("keeps a gift and its giver's name when the guest goes, singly or in bulk", async () => {
    const s = await setup();
    const one = await s.guest("Lakshmi Rao");
    const two = await s.guest("Sita Devi");
    const first = await gift(s.userId, { guestId: one, cashPaise: 1 });
    await gift(s.userId, { guestId: one, itemDescription: "Lamp" });
    const second = await gift(s.userId, { guestId: two, cashPaise: 2 });

    const list = await read<{ items: { id: string; gifts?: number }[] }>(
      listGuestsRoute,
      "/api/guests",
      s.userId,
    );
    expect(list.items.map((g) => g.gifts)).toEqual([2, 1]);
    const got = await send(getGuestRoute, "/api/guests/x", { userId: s.userId }, one);
    expect((await got.json()).guest.gifts).toBe(2);

    await send(deleteGuestRoute, "/api/guests/x", { method: "DELETE", userId: s.userId }, one);
    const bulk = await send(bulkDeleteRoute, "/api/guests/bulk-delete", {
      method: "POST",
      userId: s.userId,
      body: { guestIds: [two] },
    });
    expect(bulk.status).toBe(200);
    expect(await Gift.countDocuments()).toBe(3);
    expect(await Gift.countDocuments({ guestId: { $exists: true } })).toBe(0);
    expect((await Gift.findById(first.id).lean())!.giverName).toBe("Lakshmi Rao");
    expect((await Gift.findById(second.id).lean())!.giverName).toBe("Sita Devi");
  });

  it("leaves no link to a guest or event deleted while the gift was being saved", async () => {
    const s = await setup();
    for (let i = 0; i < 6; i++) {
      const guest = await s.guest(`G${i}`);
      const event = await s.event(`E${i}`);
      await Promise.all([
        addGift(s.userId, { guestId: guest, eventId: event, cashPaise: 1 }),
        send(deleteGuestRoute, "/api/guests/x", { method: "DELETE", userId: s.userId }, guest),
        send(deleteEventRoute, "/api/events/x", { method: "DELETE", userId: s.userId }, event),
      ]);
    }
    expect(await Gift.countDocuments({ guestId: { $exists: true } })).toBe(0);
    expect(await Gift.countDocuments({ eventId: { $exists: true } })).toBe(0);
  });

  it("removes all money records with the wedding, and no one else's", async () => {
    const s = await setup();
    await expense(s.userId);
    await gift(s.userId, { giverName: "A", cashPaise: 1 });
    const other = await createMember("admin");
    await expense(String(other.user._id));
    await gift(String(other.user._id), { giverName: "B", cashPaise: 1 });
    const slug = (await Wedding.findById(s.weddingId).lean())!.slug;
    const res = await send(deleteWeddingRoute, "/api/wedding", {
      method: "DELETE",
      userId: s.userId,
      body: { confirmSlug: slug },
    });
    expect(res.status).toBe(204);
    expect(await Expense.countDocuments({ weddingId: s.weddingId })).toBe(0);
    expect(await Gift.countDocuments({ weddingId: s.weddingId })).toBe(0);
    expect(await Expense.countDocuments()).toBe(1);
    expect(await Gift.countDocuments()).toBe(1);
  });
});

describe("gift return gifts, type and count", () => {
  it("counts a return gift as pending only when one is written down", async () => {
    const s = await setup();
    await gift(s.userId, { giverName: "None", cashPaise: 100 });
    const planned = await gift(s.userId, {
      giverName: "Planned",
      cashPaise: 200,
      returnGift: "Box",
    });
    await gift(s.userId, {
      giverName: "Given",
      itemDescription: "Lamp",
      returnGift: "Box",
      returnGiftDone: true,
    });
    expect(await read(giftSummaryRoute, "/api/gifts/summary", s.userId)).toEqual({
      totalCashPaise: 300,
      giftCount: 3,
      itemCount: 1,
      returnGiftsDone: 1,
      returnGiftsPending: 1,
    });
    expect((await gifts(s.userId, "?returnGiftDone=false")).items.map((g) => g.giverName)).toEqual([
      "Planned",
    ]);
    expect((await gifts(s.userId, "?returnGiftDone=true")).items.map((g) => g.giverName)).toEqual([
      "Given",
    ]);
    expect((await gifts(s.userId, "?returnGiftDone=false")).count).toBe(1);
    // Marking it done, then taking the return gift away, takes "done" with it.
    let res = await patchGift(s.userId, planned.id, { returnGiftDone: true });
    expect((await res.json()).gift.returnGiftDone).toBe(true);
    res = await patchGift(s.userId, planned.id, { returnGift: null });
    const cleared = (await res.json()).gift;
    expect(cleared.returnGiftDone).toBe(false);
    expect(cleared).not.toHaveProperty("returnGift");
  });

  it("stores done as false when no return gift is given, and refuses marking one done", async () => {
    const s = await setup();
    const g = await gift(s.userId, { giverName: "A", cashPaise: 5, returnGiftDone: true });
    expect(g.returnGiftDone).toBe(false);
    const res = await patchGift(s.userId, g.id, { returnGiftDone: true });
    expect(res.status).toBe(400);
    expect((await errorOf(res)).fields).toHaveProperty("returnGift");
    const both = await patchGift(s.userId, g.id, { returnGift: "Box", returnGiftDone: true });
    expect((await both.json()).gift).toMatchObject({ returnGift: "Box", returnGiftDone: true });
    // Taking it away and marking it done in one request cannot leave "done" behind.
    const bad = await patchGift(s.userId, g.id, { returnGift: null, returnGiftDone: true });
    expect(bad.status).toBe(400);
  });

  it("filters by type and counts the rows that match", async () => {
    const s = await setup();
    await gift(s.userId, { giverName: "Cash", cashPaise: 100 });
    await gift(s.userId, { giverName: "Item", itemDescription: "Lamp" });
    await gift(s.userId, { giverName: "Both", cashPaise: 50, itemDescription: "Vase" });
    const names = async (q: string) =>
      (await gifts(s.userId, q)).items.map((g) => g.giverName).sort();
    expect(await names("?type=cash")).toEqual(["Both", "Cash"]);
    expect(await names("?type=item")).toEqual(["Both", "Item"]);
    const page = await gifts(s.userId, "?type=cash&limit=1");
    expect(page.count).toBe(2);
    expect(page.items).toHaveLength(1);
    expect(page.totalCashPaise).toBe(150);
    expect((await gifts(s.userId, "")).count).toBe(3);
    const bad = await send(listGiftsRoute, "/api/gifts?type=gold", { userId: s.userId });
    expect(bad.status).toBe(400);
    const file = await sheetOf(
      await send(exportGiftsRoute, "/api/gifts/export?type=item", { userId: s.userId }),
    );
    expect(file.rowCount).toBe(4);
  });
});

describe("dashboard totals", () => {
  it("gives total spent and cash received, and the dashboard shows the spend", async () => {
    const s = await setup();
    expect(await getMoneyTotals(String(s.weddingId))).toEqual({
      totalSpentPaise: 0,
      totalCashPaise: 0,
    });
    await expense(s.userId, { amountPaise: 10 });
    await expense(s.userId, { amountPaise: 25 });
    await gift(s.userId, { giverName: "A", cashPaise: 7 });
    await gift(s.userId, { giverName: "B", itemDescription: "Lamp" });
    expect(await getMoneyTotals(String(s.weddingId))).toEqual({
      totalSpentPaise: 35,
      totalCashPaise: 7,
    });
    const dashboard = await getDashboard(String(s.weddingId), { userId: s.userId, role: "admin" });
    expect(dashboard.money.totalSpentPaise).toBe(35);
  });
});

async function sheetOf(res: Response) {
  expect(res.status).toBe(200);
  return load(Buffer.from(await res.arrayBuffer()));
}
async function load(bytes: Buffer) {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(bytes as never);
  return book.worksheets[0]!;
}
/** One file out of the .xlsx zip, as stored: exceljs tidies some values when it reads them. */
function unzip(zip: Buffer, name: string): string {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  let at = zip.readUInt32LE(end + 16);
  for (let i = 0; i < zip.readUInt16LE(end + 10); i++) {
    const [method, size, nameLength] = [
      zip.readUInt16LE(at + 10),
      zip.readUInt32LE(at + 20),
      zip.readUInt16LE(at + 28),
    ];
    if (zip.toString("utf8", at + 46, at + 46 + nameLength) === name) {
      const local = zip.readUInt32LE(at + 42);
      const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      const data = zip.subarray(start, start + size);
      return (method === 8 ? inflateRawSync(data) : data).toString("utf8");
    }
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  throw new Error(`no ${name} in the file`);
}
const rowValues = (sheet: ExcelJS.Worksheet, n: number) =>
  Array.from({ length: sheet.columnCount }, (_, i) => sheet.getRow(n).getCell(i + 1).value);

describe("Excel export", () => {
  it("writes expenses with headers, real dates, Indian numbers and a total", async () => {
    const s = await setup();
    const haldi = await s.event("Haldi");
    await expense(s.userId, {
      amountPaise: 123_456_789,
      date: "2027-01-02",
      category: "photography_video",
      mode: "bank_transfer",
      eventId: haldi,
      description: "Album",
      note: "Paid",
    });
    await expense(s.userId, { amountPaise: 11, date: "2027-01-01" });
    const res = await send(exportExpensesRoute, "/api/expenses/export", { userId: s.userId });
    expect(res.headers.get("content-disposition")).toBe(
      `attachment; filename="make-my-marriage-expenses-${todayIST()}.xlsx"`,
    );
    expect(res.headers.get("content-type")).toContain("spreadsheetml");
    expect(res.headers.get("cache-control")).toBe("no-store");
    const bytes = Buffer.from(await res.arrayBuffer());
    const sheet = await load(bytes);
    expect(rowValues(sheet, 1)).toEqual([
      "Date",
      "Category",
      "Description",
      "Amount (₹)",
      "Event",
      "Vendor",
      "Paid by",
      "Payment mode",
      "Note",
      "Recorded by",
      "Receipt",
    ]);
    const first = rowValues(sheet, 2);
    expect((first[0] as Date).toISOString()).toBe("2027-01-02T00:00:00.000Z");
    expect(first.slice(1)).toEqual([
      "Photography and video",
      "Album",
      1_234_567.89,
      "Haldi",
      null,
      "Ravi's father",
      "Bank transfer",
      "Paid",
      "admin",
      "No",
    ]);
    expect(sheet.getCell("A2").numFmt).toBe(DATE_FORMAT);
    // Stored with its escaped commas (Indian grouping); exceljs drops the escapes on reading.
    expect(unzip(bytes, "xl/styles.xml")).toContain(
      `formatCode="${RUPEE_FORMAT.replaceAll(">", "&gt;")}"`,
    );
    const readBack = RUPEE_FORMAT.replaceAll(String.fromCharCode(92), "");
    expect(sheet.getCell("D2").numFmt).toBe(readBack);
    expect(sheet.getCell("D4").numFmt).toBe(readBack);
    expect(sheet.rowCount).toBe(4);
    expect(sheet.getCell("A4").value).toBe("Total");
    expect(sheet.getCell("D4").value).toBe(1_234_568);
  });

  it("writes gifts with a cash total and the day in India", async () => {
    const s = await setup();
    const g = await gift(s.userId, { giverName: "A", cashPaise: 150, returnGift: "Saree" });
    await gift(s.userId, {
      giverName: "B",
      itemDescription: "Lamp",
      returnGift: "Box",
      returnGiftDone: true,
    });
    // 20:00 UTC is already the next day in India.
    await Gift.collection.updateOne(
      { _id: new Types.ObjectId(g.id) },
      { $set: { createdAt: new Date("2027-01-05T20:00:00Z") } },
    );
    const res = await send(exportGiftsRoute, "/api/gifts/export", { userId: s.userId });
    expect(res.headers.get("content-disposition")).toContain(
      `make-my-marriage-gifts-${todayIST()}.xlsx`,
    );
    const sheet = await sheetOf(res);
    expect(rowValues(sheet, 1)).toEqual([
      "Recorded on",
      "Giver",
      "Cash (₹)",
      "Item",
      "Event",
      "Return gift",
      "Return gift done",
      "Note",
    ]);
    expect((sheet.getCell("A2").value as Date).toISOString()).toBe("2027-01-06T00:00:00.000Z");
    expect(rowValues(sheet, 2).slice(1, 7)).toEqual(["A", 1.5, null, null, "Saree", "No"]);
    expect(rowValues(sheet, 3).slice(1, 7)).toEqual(["B", null, "Lamp", null, "Box", "Yes"]);
    expect(sheet.getCell("A4").value).toBe("Total");
    expect(sheet.getCell("C4").value).toBe(1.5);
  });

  it("never writes a formula: text that looks like one is neutralised", async () => {
    const s = await setup();
    const event = await s.event("=cmd|' /C calc'!A0");
    await expense(s.userId, {
      paidBy: "+Anil",
      description: '=HYPERLINK("http://evil","x")',
      note: "@SUM(A1)",
      eventId: event,
    });
    await gift(s.userId, {
      giverName: "-2+3",
      itemDescription: "=1+1",
      returnGift: "@x",
      note: "+1",
      cashPaise: 1,
    });
    const check = async (route: unknown, path: string, texts: string[]) => {
      const sheet = await sheetOf(await send(route, path, { userId: s.userId }));
      const values: unknown[] = [];
      sheet.eachRow((row, n) => {
        row.eachCell((cell) => {
          expect(cell.type).not.toBe(ExcelJS.ValueType.Formula);
          if (n > 1 && typeof cell.value === "string") values.push(cell.value);
        });
      });
      for (const text of texts) expect(values).toContain(`'${text}`);
      for (const v of values) expect(String(v)).not.toMatch(/^[=+\-@]/);
    };
    await check(exportExpensesRoute, "/api/expenses/export", [
      "+Anil",
      '=HYPERLINK("http://evil","x")',
      "@SUM(A1)",
      "=cmd|' /C calc'!A0",
    ]);
    await check(exportGiftsRoute, "/api/gifts/export", ["-2+3", "=1+1", "@x", "+1"]);
  });

  it("follows the list's filters, and ignores paging", async () => {
    const s = await setup();
    await expense(s.userId, { amountPaise: 100, category: "travel" });
    await expense(s.userId, { amountPaise: 200, category: "venue" });
    await gift(s.userId, {
      giverName: "A",
      cashPaise: 1,
      returnGift: "Box",
      returnGiftDone: true,
    });
    await gift(s.userId, { giverName: "B", cashPaise: 2, returnGift: "Box" });
    const spent = await sheetOf(
      await send(exportExpensesRoute, "/api/expenses/export?category=travel&limit=1", {
        userId: s.userId,
      }),
    );
    expect(spent.rowCount).toBe(3);
    expect(spent.getCell("D3").value).toBe(1);
    const given = await sheetOf(
      await send(exportGiftsRoute, "/api/gifts/export?returnGiftDone=false", { userId: s.userId }),
    );
    expect(given.rowCount).toBe(3);
    expect(given.getCell("B2").value).toBe("B");
    const bad = await send(exportExpensesRoute, "/api/expenses/export?from=yesterday", {
      userId: s.userId,
    });
    expect(bad.status).toBe(400);
  });

  it("refuses more rows than the limit instead of cutting the log short", async () => {
    const s = await setup();
    const createdBy = new Types.ObjectId(s.userId);
    await Expense.insertMany(
      Array.from({ length: MAX_EXPORT_ROWS + 1 }, (_, i) => ({
        weddingId: s.weddingId,
        amountPaise: 1,
        date: "2027-01-01",
        category: "other",
        paidBy: "A",
        mode: "cash",
        note: i === 0 ? "first" : undefined,
        createdBy,
      })),
    );
    const res = await send(exportExpensesRoute, "/api/expenses/export", { userId: s.userId });
    expect(res.status).toBe(400);
    expect((await errorOf(res)).message).toContain("5,000 rows");
    const narrowed = await send(exportExpensesRoute, "/api/expenses/export?q=first", {
      userId: s.userId,
    });
    expect((await sheetOf(narrowed)).rowCount).toBe(3);
  });
});

describe("text that would spoil an export", () => {
  // U+FFFF, U+FFFE and half of an emoji cannot be written into an .xlsx.
  const NASTY = ["a\uffffb", "a\ufffeb", "a\ud800b", "a\udfff"];
  const loads = async (res: Response) => {
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(Buffer.from(await res.arrayBuffer()) as never);
    return book.worksheets[0]!;
  };

  it("is refused on input, in every text field, while whole emoji are kept", async () => {
    const s = await setup();
    for (const text of NASTY) {
      for (const field of ["description", "paidBy", "note"]) {
        const res = await addExpense(s.userId, expenseBody({ [field]: text }));
        expect((await errorOf(res)).fields, field).toHaveProperty(field);
      }
      for (const field of ["giverName", "itemDescription", "returnGift", "note"]) {
        const res = await addGift(s.userId, { giverName: "A", cashPaise: 1, [field]: text });
        expect((await errorOf(res)).fields, field).toHaveProperty(field);
      }
    }
    const e = await expense(s.userId, {
      description: "Dhol \u{1F941} flowers",
      note: "a\nb \u{1F490}",
    });
    expect(e.description).toBe("Dhol \u{1F941} flowers");
    expect(e.note).toBe("a\nb \u{1F490}");
  });

  it("already saved, still gives a workbook that opens, with the rest of the text", async () => {
    const s = await setup();
    await expense(s.userId, { description: "fine" });
    // Written straight to the database, as a record saved before this check would be.
    await Expense.collection.insertOne({
      weddingId: s.weddingId,
      amountPaise: 100,
      date: "2027-01-19",
      category: "venue",
      paidBy: "Anil\uffff",
      mode: "cash",
      description: "x\ufffey",
      note: "\uffff=1+1",
      createdBy: new Types.ObjectId(s.userId),
    });
    const sheet = await loads(
      await send(exportExpensesRoute, "/api/expenses/export", { userId: s.userId }),
    );
    expect(sheet.rowCount).toBe(4);
    const row = sheet.getRow(3);
    expect(row.getCell(3).value).toBe("xy");
    expect(row.getCell(7).value).toBe("Anil");
    // Cleaned first, then checked: what is left cannot run as a formula.
    expect(row.getCell(9).value).toBe("'=1+1");

    await Gift.collection.insertOne({
      weddingId: s.weddingId,
      giverName: "Bad\uffffName",
      cashPaise: 5,
      returnGiftDone: false,
      createdBy: new Types.ObjectId(s.userId),
      createdAt: new Date(),
    });
    const gifted = await loads(
      await send(exportGiftsRoute, "/api/gifts/export", { userId: s.userId }),
    );
    expect(gifted.getRow(2).getCell(2).value).toBe("BadName");
  });

  it("keeps text that looks like an Excel character code as it was typed", async () => {
    const s = await setup();
    const typed = "_x0041_ and _x000D_ and _x005F_";
    await expense(s.userId, { description: typed });
    const sheet = await loads(
      await send(exportExpensesRoute, "/api/expenses/export", { userId: s.userId }),
    );
    expect(sheet.getRow(2).getCell(3).value).toBe(typed);
  });
});

describe("hostile cursors and searches answer 400, never 500", () => {
  const cursor = (value: unknown) =>
    Buffer.from(JSON.stringify([value, "a".repeat(24)])).toString("base64url");

  it("refuses a gift cursor whose time no date can hold", async () => {
    const s = await setup();
    await gift(s.userId, { giverName: "A", cashPaise: 1 });
    for (const value of [1e300, -1e300, 8.64e15 + 1]) {
      const res = await send(listGiftsRoute, `/api/gifts?cursor=${cursor(value)}`, {
        userId: s.userId,
      });
      expect(res.status, String(value)).toBe(400);
      expect((await errorOf(res)).fields).toHaveProperty("cursor");
    }
  });

  it("refuses a null byte in a search, on the lists and the exports", async () => {
    const s = await setup();
    const routes: [unknown, string][] = [
      [listExpensesRoute, "/api/expenses"],
      [exportExpensesRoute, "/api/expenses/export"],
      [listGiftsRoute, "/api/gifts"],
      [exportGiftsRoute, "/api/gifts/export"],
    ];
    for (const [route, path] of routes) {
      const res = await send(route, `${path}?q=a%00b`, { userId: s.userId });
      expect(res.status, path).toBe(400);
      expect((await errorOf(res)).fields).toHaveProperty("q");
    }
    // An ordinary search still works.
    expect((await expenses(s.userId, "?q=flowers")).items).toEqual([]);
  });

  it("does the same on the guest list: search, household and its newest-first cursor", async () => {
    const s = await setup();
    await s.guest("Lakshmi");
    for (const query of ["q=%00", "household=%00"]) {
      const res = await send(listGuestsRoute, `/api/guests?${query}`, { userId: s.userId });
      expect(res.status, query).toBe(400);
    }
    const far = Buffer.from(JSON.stringify(["-createdAt", 1e300, "a".repeat(24)])).toString(
      "base64url",
    );
    const res = await send(listGuestsRoute, `/api/guests?sort=-createdAt&cursor=${far}`, {
      userId: s.userId,
    });
    expect(res.status).toBe(400);
  });
});

describe("review fixes", () => {
  // Built from character codes, so no odd character sits in this file.
  const FFFF = String.fromCharCode(0xffff);
  const HALF = String.fromCharCode(0xd83d);
  const TAB = String.fromCharCode(9);
  const EMOJI = String.fromCodePoint(0x1f600);

  it("cleans search text from an address bar instead of breaking the page", () => {
    expect(cleanSearchText(`Lakshmi${TAB}Rao`, 100)).toBe("Lakshmi Rao");
    // Cutting 99 letters plus an emoji at 100 leaves half of it, which is dropped.
    expect(cleanSearchText(`${"a".repeat(99)}${EMOJI}`, 100)).toBe("a".repeat(99));
    expect(cleanSearchText(`a${FFFF}b${HALF}`, 100)).toBe("ab");
    // A whole emoji is kept.
    expect(cleanSearchText(`${EMOJI} ok`, 100)).toBe(`${EMOJI} ok`);

    const guests = parseGuestFilters(
      new URLSearchParams({ q: `${"a".repeat(99)}${EMOJI}`, household: `Rao${FFFF}` }),
    );
    expect(guests.q).toBe("a".repeat(99));
    expect(guests.household).toBe("Rao");
    expect(parseStatusFilters(new URLSearchParams({ q: `a${TAB}b` })).q).toBe("a b");
  });

  it("filters guests by a search with a tab, or by a household holding an odd character", async () => {
    const s = await setup();
    const rao = await s.guest("Lakshmi Rao");
    await Guest.updateOne({ _id: rao }, { household: `Rao${FFFF}` });
    const tab = await send(listGuestsRoute, `/api/guests?q=${encodeURIComponent(`a${TAB}b`)}`, {
      userId: s.userId,
    });
    expect(tab.status).toBe(200);
    const res = await send(
      listGuestsRoute,
      `/api/guests?household=${encodeURIComponent(`Rao${FFFF}`)}`,
      { userId: s.userId },
    );
    expect(res.status).toBe(200);
    expect((await res.json()).items).toHaveLength(1);
  });

  it("answers 400, not 500, to a task search with a null byte", async () => {
    const { GET: listTasksRoute } = await import("@/app/api/tasks/route");
    const s = await setup();
    const res = await send(listTasksRoute, "/api/tasks?q=a%00b", { userId: s.userId });
    expect(res.status).toBe(400);
    expect((await errorOf(res)).fields).toHaveProperty("q");
  });

  it("refuses an expense cursor that does not hold a real date", async () => {
    const s = await setup();
    await expense(s.userId);
    const cursor = (value: unknown) =>
      Buffer.from(JSON.stringify([value, "a".repeat(24)])).toString("base64url");
    for (const value of ["zzz", "2027-02-31", "2027-1-1", ""]) {
      const res = await send(listExpensesRoute, `/api/expenses?cursor=${cursor(value)}`, {
        userId: s.userId,
      });
      expect(res.status, value).toBe(400);
      expect((await errorOf(res)).fields).toHaveProperty("cursor");
    }
    // A real date is still a cursor.
    const ok = await send(listExpensesRoute, `/api/expenses?cursor=${cursor("2027-01-20")}`, {
      userId: s.userId,
    });
    expect(ok.status).toBe(200);
  });

  it("keeps a gift's guest and name together when two edits overlap", async () => {
    const s = await setup();
    const alpha = await s.guest("Alpha");
    const beta = await s.guest("Beta");
    for (let i = 0; i < 6; i++) {
      const g = await gift(s.userId, { guestId: alpha, cashPaise: 1 });
      await Promise.all([
        patchGift(s.userId, g.id, { guestId: beta }),
        patchGift(s.userId, g.id, { guestId: alpha, note: "x" }),
      ]);
      const stored = await Gift.findById(g.id).lean();
      const expected = String(stored!.guestId) === beta ? "Beta" : "Alpha";
      expect(stored!.giverName, `round ${i}`).toBe(expected);
    }
  });

  it("leaves no expense or gift behind when the wedding is deleted while it is saved", async () => {
    for (let i = 0; i < 4; i++) {
      const s = await setup();
      const slug = (await Wedding.findById(s.weddingId).lean())!.slug;
      const results = await Promise.all([
        addExpense(s.userId, expenseBody()),
        addGift(s.userId, { giverName: "A", cashPaise: 1 }),
        send(deleteWeddingRoute, "/api/wedding", {
          method: "DELETE",
          userId: s.userId,
          body: { confirmSlug: slug },
        }),
      ]);
      // A save that lost the race is refused, never a server error.
      expect([201, 404, 401, 403]).toContain(results[0].status);
      expect([201, 404, 401, 403]).toContain(results[1].status);
      expect(await Expense.countDocuments({ weddingId: s.weddingId }), `round ${i}`).toBe(0);
      expect(await Gift.countDocuments({ weddingId: s.weddingId }), `round ${i}`).toBe(0);
    }
  });

  it("groups 100 crore the Indian way, and still groups smaller amounts as before", async () => {
    const s = await setup();
    await expense(s.userId, { amountPaise: 100_000_000_000, date: "2027-01-02" });
    await expense(s.userId, { amountPaise: 123_456, date: "2027-01-01" });
    const res = await send(exportExpensesRoute, "/api/expenses/export", { userId: s.userId });
    const bytes = Buffer.from(await res.arrayBuffer());
    const sheet = await load(bytes);
    const stripped = (format: string) => format.replaceAll(String.fromCharCode(92), "");
    expect(sheet.getCell("D2").value).toBe(1_000_000_000);
    expect(sheet.getCell("D2").numFmt).toBe(stripped(HUGE_RUPEE_FORMAT));
    expect(sheet.getCell("D3").numFmt).toBe(stripped(RUPEE_FORMAT));
    // The total is over the line too.
    expect(sheet.getCell("D4").numFmt).toBe(stripped(HUGE_RUPEE_FORMAT));
    expect(unzip(bytes, "xl/styles.xml")).toContain(`formatCode="${HUGE_RUPEE_FORMAT}"`);
  });
});
