import ExcelJS from "exceljs";
import mongoose, { Types } from "mongoose";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as dashboardRoute } from "@/app/api/dashboard/route";
import {
  DELETE as deleteExpenseRoute,
  PATCH as patchExpenseRoute,
} from "@/app/api/expenses/[id]/route";
import { GET as exportRoute } from "@/app/api/expenses/export/route";
import { GET as listRoute, POST as createRoute } from "@/app/api/expenses/route";
import { POST as confirmRoute } from "@/app/api/files/[id]/confirm/route";
import { GET as downloadRoute } from "@/app/api/files/[id]/download-url/route";
import { DELETE as deleteFileRoute } from "@/app/api/files/[id]/route";
import { POST as uploadUrlRoute } from "@/app/api/files/upload-url/route";
import { DELETE as deleteWeddingRoute } from "@/app/api/wedding/route";
import { cleanupStaleFiles } from "@/modules/files/cleanup";
import { FileRecord } from "@/modules/files/model";
import { Expense } from "@/modules/money/model";
import { Wedding } from "@/modules/weddings/model";
import { createMember, emptyDb, request, resetDb } from "../helpers";

// Storage is an in-memory fake: no network, no real bucket.
const store = vi.hoisted(() => ({
  objects: new Map<string, number>(),
  failDeletes: false,
  prefixDeletes: [] as string[],
}));
vi.mock("@/lib/storage", async () => {
  const { ApiError } = await import("@/lib/errors");
  return {
    UPLOAD_URL_TTL_SECONDS: 300,
    DOWNLOAD_URL_TTL_SECONDS: 600,
    storageConfigured: () => false,
    createUploadUrl: async (_key: string, contentType: string) => ({
      url: "https://storage.test/put",
      headers: { "Content-Type": contentType },
    }),
    createDownloadUrl: async () => "https://storage.test/get",
    headObject: async (key: string) =>
      store.objects.has(key) ? { size: store.objects.get(key)!, contentType: "image/jpeg" } : null,
    deleteObject: async (key: string) => {
      if (store.failDeletes) throw new ApiError("STORAGE_UNAVAILABLE");
      store.objects.delete(key);
    },
    deletePrefix: async (prefix: string) => {
      store.prefixDeletes.push(prefix);
      for (const k of [...store.objects.keys()]) {
        if (k.startsWith(prefix)) store.objects.delete(k);
      }
      return 0;
    },
  };
});

beforeAll(resetDb);
beforeEach(async () => {
  await emptyDb();
  store.objects.clear();
  store.failDeletes = false;
  store.prefixDeletes.length = 0;
});
afterEach(() => vi.restoreAllMocks());
afterAll(() => mongoose.disconnect());

type Route = (req: never, ctx: never) => Promise<Response>;
type Options = Parameters<typeof request>[1];
const send = async (route: unknown, path: string, options: Options = {}, id?: string) =>
  (route as Route)(
    (await request(path, options)) as never,
    { params: Promise.resolve({ id }) } as never,
  );

async function member() {
  const m = await createMember("admin");
  return { userId: String(m.user._id), weddingId: m.weddingId };
}

/** A photo uploaded and confirmed, as the panel does it. */
async function receipt(userId: string, name = "bill.jpg", confirm = true) {
  const asked = await send(uploadUrlRoute, "/api/files/upload-url", {
    method: "POST",
    userId,
    body: { purpose: "receipt", contentType: "image/jpeg", sizeBytes: 1000, fileName: name },
  });
  expect(asked.status).toBe(201);
  const { fileId } = await asked.json();
  const file = (await FileRecord.findById(fileId))!;
  store.objects.set(file.objectKey, 1000);
  if (confirm) {
    await send(confirmRoute, "/api/files/x/confirm", { method: "POST", userId, body: {} }, fileId);
  }
  return { id: fileId as string, key: file.objectKey };
}

const body = (extra: Record<string, unknown> = {}) => ({
  amountPaise: 4_500_000,
  date: "2026-10-20",
  category: "decoration",
  paidBy: "Ravi's father",
  mode: "upi",
  ...extra,
});
const create = (userId: string, extra: Record<string, unknown> = {}) =>
  send(createRoute, "/api/expenses", { method: "POST", userId, body: body(extra) });
const made = async (userId: string, extra: Record<string, unknown> = {}) => {
  const res = await create(userId, extra);
  expect(res.status).toBe(201);
  return (await res.json()).expense;
};
const patch = (userId: string, id: string, changes: Record<string, unknown>) =>
  send(patchExpenseRoute, "/api/expenses/x", { method: "PATCH", userId, body: changes }, id);
const remove = (userId: string, id: string) =>
  send(deleteExpenseRoute, "/api/expenses/x", { method: "DELETE", userId }, id);
const deleteFile = (userId: string, id: string) =>
  send(deleteFileRoute, "/api/files/x", { method: "DELETE", userId }, id);
const download = (userId: string, id: string) =>
  send(downloadRoute, "/api/files/x/download-url", { userId }, id);
const dashboard = async (userId: string) =>
  (await send(dashboardRoute, "/api/dashboard", { userId })).json();
const used = async (weddingId: unknown) => (await Wedding.findById(weddingId))!.storageUsedBytes;
const exists = (id: string) => FileRecord.exists({ _id: id });

describe("attaching a receipt", () => {
  it("shows hasReceipt, the file id, name and date, and nothing about storage", async () => {
    const { userId } = await member();
    const file = await receipt(userId, "mandap-receipt.jpg");
    const expense = await made(userId, { receiptFileId: file.id });
    expect(expense).toMatchObject({
      hasReceipt: true,
      receiptFileId: file.id,
      receiptFileName: "mandap-receipt.jpg",
    });
    expect(expense.receiptUploadedAt).toMatch(/^\d{4}-/);
    expect((await FileRecord.findById(file.id))!.attachedAt).toBeInstanceOf(Date);

    const list = await send(listRoute, "/api/expenses", { userId });
    const patched = await patch(userId, expense.id, { note: "x" });
    const dash = await send(dashboardRoute, "/api/dashboard", { userId });
    for (const text of [
      JSON.stringify(expense),
      await list.text(),
      await patched.text(),
      await dash.text(),
    ]) {
      expect(text).not.toContain(file.key);
      expect(text).not.toMatch(/objectKey|receiptKey|weddings\/|storage\.test|B2_|backblaze/i);
    }
  });

  it("without a receipt says so and has no receipt fields", async () => {
    const { userId } = await member();
    const expense = await made(userId);
    expect(expense.hasReceipt).toBe(false);
    expect(expense).not.toHaveProperty("receiptFileId");
  });

  it("refuses every unusable file with the same answer, and saves nothing", async () => {
    const a = await member();
    const b = await member();
    const theirs = await receipt(b.userId);
    const pending = await receipt(a.userId, "p.jpg", false);
    const photo = await receipt(a.userId);
    await FileRecord.updateOne({ _id: photo.id }, { purpose: "photo" });
    const taken = await receipt(a.userId);
    await made(a.userId, { receiptFileId: taken.id });

    const answers: string[] = [];
    for (const id of [theirs.id, pending.id, photo.id, taken.id, String(new Types.ObjectId())]) {
      const res = await create(a.userId, { receiptFileId: id });
      expect(res.status).toBe(400);
      answers.push(await res.text());
    }
    expect(new Set(answers).size).toBe(1);
    expect(JSON.parse(answers[0]!).error.fields).toEqual({
      receiptFileId: "Upload the receipt again.",
    });
    expect((await create(a.userId, { receiptFileId: "nope" })).status).toBe(400);
    expect(await Expense.countDocuments({ weddingId: a.weddingId })).toBe(1);
    expect((await FileRecord.findById(theirs.id))!.attachedAt).toBeUndefined();
  });

  it("lets only one of two expenses saved at once take a file", async () => {
    const { userId, weddingId } = await member();
    const file = await receipt(userId);
    const results = await Promise.all([
      create(userId, { receiptFileId: file.id }),
      create(userId, { receiptFileId: file.id }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 400]);
    expect(await Expense.countDocuments({ weddingId })).toBe(1);
  });

  it("refuses another expense's receipt on update, keeping both as they were", async () => {
    const { userId } = await member();
    const file = await receipt(userId);
    await made(userId, { receiptFileId: file.id });
    const other = await made(userId);
    expect((await patch(userId, other.id, { receiptFileId: file.id })).status).toBe(400);
    expect((await Expense.findById(other.id))!.receiptFileId).toBeUndefined();
  });
});

describe("replacing and removing", () => {
  it("replacing deletes the old file and lowers the counter", async () => {
    const { userId, weddingId } = await member();
    const first = await receipt(userId);
    const expense = await made(userId, { receiptFileId: first.id });
    const second = await receipt(userId);
    const res = await patch(userId, expense.id, { receiptFileId: second.id });
    expect((await res.json()).expense.receiptFileId).toBe(second.id);
    expect(await exists(first.id)).toBeNull();
    expect(store.objects.has(first.key)).toBe(false);
    expect(await used(weddingId)).toBe(1000);
  });

  it("a rejected replacement keeps the old photo", async () => {
    const { userId } = await member();
    const first = await receipt(userId);
    const expense = await made(userId, { receiptFileId: first.id });
    const res = await patch(userId, expense.id, { receiptFileId: String(new Types.ObjectId()) });
    expect(res.status).toBe(400);
    expect(await exists(first.id)).not.toBeNull();
    expect((await Expense.findById(expense.id))!.receiptFileId!.toString()).toBe(first.id);
  });

  it("sending the same file again, or other changes, keeps it", async () => {
    const { userId } = await member();
    const file = await receipt(userId);
    const expense = await made(userId, { receiptFileId: file.id });
    expect((await patch(userId, expense.id, { receiptFileId: file.id })).status).toBe(200);
    expect((await patch(userId, expense.id, { note: "x" })).status).toBe(200);
    expect(await exists(file.id)).not.toBeNull();
    expect(store.objects.has(file.key)).toBe(true);
  });

  it("null removes the photo", async () => {
    const { userId, weddingId } = await member();
    const file = await receipt(userId);
    const expense = await made(userId, { receiptFileId: file.id });
    const res = await patch(userId, expense.id, { receiptFileId: null });
    expect((await res.json()).expense.hasReceipt).toBe(false);
    expect(await exists(file.id)).toBeNull();
    expect(await used(weddingId)).toBe(0);
  });

  it("deleting the expense deletes the file", async () => {
    const { userId, weddingId } = await member();
    const file = await receipt(userId);
    const expense = await made(userId, { receiptFileId: file.id });
    expect((await remove(userId, expense.id)).status).toBe(204);
    expect(await exists(file.id)).toBeNull();
    expect(store.objects.has(file.key)).toBe(false);
    expect(await used(weddingId)).toBe(0);
  });

  it("still succeeds when storage fails, leaving the file marked for the cleanup", async () => {
    const { userId, weddingId } = await member();
    const one = await receipt(userId);
    const two = await receipt(userId);
    const a = await made(userId, { receiptFileId: one.id });
    const b = await made(userId, { receiptFileId: two.id });
    store.failDeletes = true;
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await patch(userId, a.id, { receiptFileId: null })).status).toBe(200);
    expect((await remove(userId, b.id)).status).toBe(204);
    for (const f of [one, two]) {
      expect((await FileRecord.findById(f.id))!.deleteFailedAt).toBeInstanceOf(Date);
    }
    store.failDeletes = false;
    expect(await cleanupStaleFiles()).toEqual({ removed: 2, failed: 0 });
    expect(await used(weddingId)).toBe(0);
  });
});

describe("letting go of a receipt", () => {
  it("is recorded with the expense change, even if nothing runs after it", async () => {
    const { userId, weddingId } = await member();
    const one = await receipt(userId);
    const two = await receipt(userId);
    const a = await made(userId, { receiptFileId: one.id });
    const b = await made(userId, { receiptFileId: two.id });
    // The step after the commit never gets to the file, as when the function is stopped.
    vi.spyOn(FileRecord, "findOneAndUpdate").mockImplementation(() => {
      throw new Error("stopped");
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await patch(userId, a.id, { receiptFileId: null })).status).toBe(200);
    expect((await remove(userId, b.id)).status).toBe(204);
    vi.restoreAllMocks();
    for (const f of [one, two]) {
      expect((await FileRecord.findById(f.id))!.deleteFailedAt).toBeInstanceOf(Date);
    }
    expect(await cleanupStaleFiles()).toEqual({ removed: 2, failed: 0 });
    expect(await used(weddingId)).toBe(0);
  });

  it("treats its own id in capitals as the same photo", async () => {
    const { userId } = await member();
    const file = await receipt(userId);
    const expense = await made(userId, { receiptFileId: file.id });
    const res = await patch(userId, expense.id, { receiptFileId: file.id.toUpperCase() });
    expect(res.status).toBe(200);
    expect((await res.json()).expense.receiptFileId).toBe(file.id);
    expect((await FileRecord.findById(file.id))!.deleteFailedAt).toBeUndefined();
  });
});

describe("the files API and attached receipts", () => {
  it("won't delete a file an expense holds", async () => {
    const { userId } = await member();
    const file = await receipt(userId);
    await made(userId, { receiptFileId: file.id });
    const res = await deleteFile(userId, file.id);
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe("FILE_IN_USE");
    expect(store.objects.has(file.key)).toBe(true);
    expect((await FileRecord.findById(file.id))!.deleteFailedAt).toBeUndefined();
    expect((await download(userId, file.id)).status).toBe(200);
  });

  it("another wedding's attached file is simply not found", async () => {
    const a = await member();
    const b = await member();
    const file = await receipt(a.userId);
    await made(a.userId, { receiptFileId: file.id });
    expect((await deleteFile(b.userId, file.id)).status).toBe(404);
    expect((await download(b.userId, file.id)).status).toBe(404);
  });

  it("the cleanup removes confirmed photos nobody took after a day, and only those", async () => {
    const { userId, weddingId } = await member();
    const orphan = await receipt(userId);
    const fresh = await receipt(userId);
    const held = await receipt(userId);
    await made(userId, { receiptFileId: held.id });
    const old = new Date(Date.now() - 25 * 3600_000);
    await FileRecord.updateMany({ _id: { $in: [orphan.id, held.id] } }, { confirmedAt: old });
    expect(await cleanupStaleFiles()).toEqual({ removed: 1, failed: 0 });
    expect(await exists(orphan.id)).toBeNull();
    expect(await exists(fresh.id)).not.toBeNull();
    expect(await exists(held.id)).not.toBeNull();
    expect(await used(weddingId)).toBe(2000);
  });
});

describe("deleting the wedding", () => {
  it("removes expense receipts, their records and their objects", async () => {
    const { userId, weddingId } = await member();
    const file = await receipt(userId);
    await made(userId, { receiptFileId: file.id });
    const slug = (await Wedding.findById(weddingId))!.slug;
    const res = await send(deleteWeddingRoute, "/api/wedding", {
      method: "DELETE",
      userId,
      body: { confirmSlug: slug },
    });
    expect(res.status).toBe(204);
    expect(store.prefixDeletes).toHaveLength(1);
    expect(file.key.startsWith(store.prefixDeletes[0]!)).toBe(true);
    expect(store.objects.size).toBe(0);
    expect(await FileRecord.countDocuments({ weddingId })).toBe(0);
    expect(await Expense.countDocuments({ weddingId })).toBe(0);
  });
});

describe("Excel export", () => {
  it("has a Receipt column of Yes or No, no links, and text that can't run as a formula", async () => {
    const { userId } = await member();
    const file = await receipt(userId, "=cmd.jpg");
    await made(userId, {
      receiptFileId: file.id,
      date: "2026-10-21",
      description: "=HYPERLINK(1)",
      paidBy: "+1",
      note: "@SUM(A1)",
    });
    await made(userId);
    const res = await send(exportRoute, "/api/expenses/export", { userId });
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(await res.arrayBuffer());
    const sheet = book.worksheets[0]!;
    const header = (sheet.getRow(1).values as unknown[]).slice(1);
    expect(header.at(-1)).toBe("Receipt");
    const answers = [2, 3].map((r) => sheet.getRow(r).getCell(header.length).value);
    expect(answers.sort()).toEqual(["No", "Yes"]);
    sheet.eachRow((row) =>
      row.eachCell((cell) => {
        expect(cell.formula).toBeFalsy();
        if (typeof cell.value === "string") {
          expect(cell.value).not.toMatch(/^[=+@-]|https?:|weddings\//);
        }
      }),
    );
  });
});

describe("dashboard money", () => {
  it("totals the wedding's spending and names the last one recorded", async () => {
    const { userId } = await member();
    const other = await member();
    await made(other.userId, { amountPaise: 999 });
    await made(userId, { amountPaise: 120_000_000, date: "2026-11-01" });
    await made(userId, { amountPaise: 4_500_000, date: "2026-10-22", description: "Flowers" });
    expect((await dashboard(userId)).money).toEqual({
      totalSpentPaise: 124_500_000,
      lastExpense: { description: "Flowers", amountPaise: 4_500_000, date: "2026-10-22" },
    });
  });

  it("is zero with nothing spent, and falls back to the category name", async () => {
    const { userId } = await member();
    expect((await dashboard(userId)).money).toEqual({ totalSpentPaise: 0, lastExpense: null });
    await made(userId);
    expect((await dashboard(userId)).money.lastExpense.description).toBe("Decoration");
  });

  it("needs a session", async () => {
    expect((await send(dashboardRoute, "/api/dashboard")).status).toBe(401);
  });
});
