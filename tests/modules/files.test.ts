import mongoose, { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE as deleteFileRoute } from "@/app/api/files/[id]/route";
import { POST as confirmRoute } from "@/app/api/files/[id]/confirm/route";
import { GET as downloadRoute } from "@/app/api/files/[id]/download-url/route";
import { POST as uploadUrlRoute } from "@/app/api/files/upload-url/route";
import { DELETE as deleteWeddingRoute } from "@/app/api/wedding/route";
import { ApiError } from "@/lib/errors";
import { RateLimit } from "@/lib/rate-limit";
import { cleanupStaleFiles } from "@/modules/files/cleanup";
import { buildKey, extensionFor } from "@/modules/files/keys";
import { FileRecord } from "@/modules/files/model";
import { cleanFileName } from "@/modules/files/schema";
import { Wedding } from "@/modules/weddings/model";
import { createMember, createUser, emptyDb, request, resetDb } from "../helpers";

// The storage layer is replaced by an in-memory fake: no network, no real bucket.
const store = vi.hoisted(() => ({
  objects: new Map<string, { size: number; contentType: string }>(),
  failDeletes: false,
  prefixDeletes: [] as string[],
  configured: false,
}));
vi.mock("@/lib/storage", async () => {
  const { ApiError } = await import("@/lib/errors");
  return {
    UPLOAD_URL_TTL_SECONDS: 300,
    DOWNLOAD_URL_TTL_SECONDS: 600,
    createUploadUrl: async (key: string, contentType: string) => ({
      url: `https://storage.test/put/${key}`,
      headers: { "Content-Type": contentType },
    }),
    createDownloadUrl: async (key: string) => `https://storage.test/get/${key}`,
    headObject: async (key: string) => store.objects.get(key) ?? null,
    deleteObject: async (key: string) => {
      if (store.failDeletes) throw new ApiError("STORAGE_UNAVAILABLE");
      store.objects.delete(key);
    },
    storageConfigured: () => store.configured,
    deletePrefix: async (prefix: string) => {
      if (store.failDeletes) throw new ApiError("STORAGE_UNAVAILABLE");
      store.prefixDeletes.push(prefix);
      for (const k of [...store.objects.keys()]) if (k.startsWith(prefix)) store.objects.delete(k);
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
  store.configured = false;
  vi.unstubAllEnvs();
});
afterAll(() => mongoose.disconnect());

type Route = (req: never, ctx: never) => Promise<Response>;
type Options = Parameters<typeof request>[1];
const send = async (route: unknown, path: string, options: Options = {}, id?: string) =>
  (route as Route)(
    (await request(path, options)) as never,
    { params: Promise.resolve({ id }) } as never,
  );
const errorOf = async (res: Response) =>
  (await res.json()).error as { code: string; message: string; fields?: Record<string, string> };

const body = (over: Record<string, unknown> = {}) => ({
  purpose: "receipt",
  contentType: "image/jpeg",
  sizeBytes: 1000,
  fileName: "bill.jpg",
  ...over,
});
const ask = (userId: string, over: Record<string, unknown> = {}) =>
  send(uploadUrlRoute, "/api/files/upload-url", { method: "POST", userId, body: body(over) });

async function member(role: "admin" | "manager" = "admin") {
  const m = await createMember(role);
  return { userId: String(m.user._id), weddingId: m.weddingId };
}
/** Asks for a link and "uploads" the object, as the browser would. */
async function uploaded(userId: string, over: Record<string, unknown> = {}, put = true) {
  const res = await ask(userId, over);
  expect(res.status).toBe(201);
  const data = await res.json();
  const file = (await FileRecord.findById(data.fileId))!;
  if (put) {
    store.objects.set(file.objectKey, {
      size: (over.sizeBytes as number) ?? 1000,
      contentType: (over.contentType as string) ?? "image/jpeg",
    });
  }
  return { data, file };
}
const confirm = (userId: string, id: string) =>
  send(confirmRoute, `/api/files/${id}/confirm`, { method: "POST", userId, body: {} }, id);
const download = (userId: string, id: string) =>
  send(downloadRoute, `/api/files/${id}/download-url`, { userId }, id);
const remove = (userId: string, id: string) =>
  send(deleteFileRoute, `/api/files/${id}`, { method: "DELETE", userId }, id);
const used = async (weddingId: unknown) => (await Wedding.findById(weddingId))!.storageUsedBytes;

describe("keys and names", () => {
  it("maps only the three image types to an extension", () => {
    expect(extensionFor("image/jpeg")).toBe("jpg");
    expect(extensionFor("image/png")).toBe("png");
    expect(extensionFor("image/webp")).toBe("webp");
    for (const t of ["application/pdf", "image/gif", "text/html", "__proto__", "constructor", ""]) {
      expect(extensionFor(t), t).toBeUndefined();
    }
  });

  it("builds <prefix>/weddings/<weddingId>/receipts/<fileId>.<ext>", () => {
    vi.stubEnv("STORAGE_KEY_PREFIX", "");
    const w = new Types.ObjectId();
    const f = new Types.ObjectId();
    const key = buildKey(w, "receipt", f, "image/png");
    expect(key).toBe(`local/weddings/${w}/receipts/${f}.png`);
  });

  it("cleans a file name for display and never uses it in a key", async () => {
    expect(cleanFileName("..\\..\\etc/passwd.jpg")).toBe("passwd.jpg");
    expect(cleanFileName("a\u0000b\nc.png")).toBe("abc.png");
    expect(cleanFileName("C:\\fakepath\\a.jpg")).toBe("a.jpg");
    expect(cleanFileName("x".repeat(500)).length).toBe(120);
    const { userId } = await member();
    const { file } = await uploaded(userId, { fileName: "../../evil name.jpg" });
    expect(file.objectKey).not.toMatch(/evil|\.\.| /);
    expect(file.originalName).toBe("evil name.jpg");
  });
});

describe("POST /api/files/upload-url", () => {
  it("returns the file id, a 5-minute link and the headers to send, and saves a pending file", async () => {
    const { userId, weddingId } = await member("manager");
    const res = await ask(userId);
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(Object.keys(data).sort()).toEqual([
      "expiresInSeconds",
      "fileId",
      "headers",
      "uploadUrl",
    ]);
    expect(data.expiresInSeconds).toBe(300);
    expect(data.headers).toEqual({ "Content-Type": "image/jpeg" });
    const file = (await FileRecord.findById(data.fileId))!;
    expect(file.status).toBe("pending");
    expect(String(file.weddingId)).toBe(String(weddingId));
    expect(file.objectKey).toBe(`local/weddings/${weddingId}/receipts/${data.fileId}.jpg`);
    expect(file.sizeBytes).toBe(1000);
    expect(String(file.uploadedBy)).toBe(userId);
  });

  it.each([
    ["an unknown purpose", { purpose: "avatar" }, 400, "VALIDATION_FAILED"],
    [
      "the photo purpose (Phase 8)",
      { purpose: "photo", contentType: "image/jpeg" },
      400,
      "FILE_TYPE_NOT_ALLOWED",
    ],
    ["a PDF", { contentType: "application/pdf" }, 400, "FILE_TYPE_NOT_ALLOWED"],
    ["a GIF", { contentType: "image/gif" }, 400, "FILE_TYPE_NOT_ALLOWED"],
    ["an uppercase type", { contentType: "IMAGE/JPEG" }, 400, "FILE_TYPE_NOT_ALLOWED"],
    ["zero size", { sizeBytes: 0 }, 400, "VALIDATION_FAILED"],
    ["a negative size", { sizeBytes: -5 }, 400, "VALIDATION_FAILED"],
    ["a fractional size", { sizeBytes: 10.5 }, 400, "VALIDATION_FAILED"],
    ["a size as text", { sizeBytes: "100" }, 400, "VALIDATION_FAILED"],
    ["over 5 MB", { sizeBytes: 5 * 1024 * 1024 + 1 }, 413, "FILE_TOO_LARGE"],
  ])("refuses %s", async (_name, over, status, code) => {
    const { userId, weddingId } = await member();
    const res = await ask(userId, over);
    expect(res.status).toBe(status);
    expect((await errorOf(res)).code).toBe(code);
    expect(await FileRecord.countDocuments({ weddingId })).toBe(0);
  });

  it("accepts exactly 5 MB", async () => {
    const { userId } = await member();
    expect((await ask(userId, { sizeBytes: 5 * 1024 * 1024 })).status).toBe(201);
  });

  it("stops at the per-wedding cap, counting ready and pending files", async () => {
    vi.stubEnv("STORAGE_WEDDING_CAP_BYTES", "3000");
    const { userId, weddingId } = await member();
    await Wedding.updateOne({ _id: weddingId }, { storageUsedBytes: 1000 }); // ready bytes
    expect((await ask(userId, { sizeBytes: 1000 })).status).toBe(201); // pending 1000
    expect((await ask(userId, { sizeBytes: 1000 })).status).toBe(201); // total now 3000
    const full = await ask(userId, { sizeBytes: 1 });
    expect(full.status).toBe(409);
    expect((await errorOf(full)).code).toBe("STORAGE_FULL");
    expect(await FileRecord.countDocuments({ weddingId })).toBe(2);
  });

  it("counts another wedding's files separately", async () => {
    vi.stubEnv("STORAGE_WEDDING_CAP_BYTES", "1500");
    const a = await member();
    const b = await member();
    expect((await ask(a.userId, { sizeBytes: 1000 })).status).toBe(201);
    expect((await ask(b.userId, { sizeBytes: 1000 })).status).toBe(201);
  });

  it("limits each member to 30 upload links an hour", async () => {
    const { userId } = await member();
    const now = new Date();
    await RateLimit.insertMany(
      Array.from({ length: 30 }, () => ({
        key: `upload-url:${userId}`,
        expiresAt: new Date(now.getTime() + 3_600_000),
      })),
    );
    const res = await ask(userId);
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBeTruthy();
    // Another member is not affected.
    const other = await member();
    expect((await ask(other.userId)).status).toBe(201);
  });

  it("takes the wedding from the session, ignoring one in the body", async () => {
    const a = await member();
    const b = await member();
    const res = await ask(a.userId, { weddingId: String(b.weddingId) });
    const file = (await FileRecord.findById((await res.json()).fileId))!;
    expect(String(file.weddingId)).toBe(String(a.weddingId));
  });
});

describe("POST /api/files/:id/confirm", () => {
  it("marks the file ready, records the verified size and adds it to the wedding's use", async () => {
    const { userId, weddingId } = await member();
    const { data } = await uploaded(userId);
    const res = await confirm(userId, data.fileId);
    expect(res.status).toBe(200);
    const { file } = await res.json();
    expect(file).toMatchObject({ id: data.fileId, status: "ready", sizeBytes: 1000 });
    const saved = (await FileRecord.findById(data.fileId))!;
    expect(saved.status).toBe("ready");
    expect(saved.confirmedAt).toBeInstanceOf(Date);
    expect(await used(weddingId)).toBe(1000);
  });

  it("is idempotent: confirming twice counts once", async () => {
    const { userId, weddingId } = await member();
    const { data } = await uploaded(userId);
    expect((await confirm(userId, data.fileId)).status).toBe(200);
    expect((await confirm(userId, data.fileId)).status).toBe(200);
    await Promise.all([confirm(userId, data.fileId), confirm(userId, data.fileId)]);
    expect(await used(weddingId)).toBe(1000);
  });

  const mismatches: [string, Record<string, unknown>, boolean, Record<string, unknown>][] = [
    ["the object is missing", {}, false, {}],
    ["the size differs", { sizeBytes: 1000 }, true, { size: 999 }],
    ["the type differs", {}, true, { contentType: "image/png" }],
    ["the object is over 5 MB", { sizeBytes: 1000 }, true, { size: 6 * 1024 * 1024 }],
  ];
  it.each(mismatches)(
    "fails when %s, deleting a wrong object but keeping the record",
    async (_n, over, put, actual) => {
      const { userId, weddingId } = await member();
      const { data, file } = await uploaded(userId, { ...over }, false);
      if (put) {
        store.objects.set(file.objectKey, { size: 1000, contentType: "image/jpeg", ...actual });
      }
      const res = await confirm(userId, data.fileId);
      expect(res.status).toBe(400);
      expect((await errorOf(res)).code).toBe("FILE_NOT_UPLOADED");
      expect(store.objects.has(file.objectKey)).toBe(false);
      // Still pending, so a late PUT stays findable by the cleanup.
      expect((await FileRecord.findById(data.fileId))!.status).toBe("pending");
      expect(await used(weddingId)).toBe(0);
    },
  );

  it("a late upload after an early confirm can still be confirmed, and is cleaned up if not", async () => {
    const { userId, weddingId } = await member();
    const { data, file } = await uploaded(userId, {}, false);
    expect((await confirm(userId, data.fileId)).status).toBe(400); // PUT not landed yet
    store.objects.set(file.objectKey, { size: 1000, contentType: "image/jpeg" }); // it lands
    expect((await confirm(userId, data.fileId)).status).toBe(200);
    expect(await used(weddingId)).toBe(1000);
    // Never confirmed: the object is removed with the record.
    const lost = await uploaded(userId, {}, false);
    await confirm(userId, lost.data.fileId);
    store.objects.set(lost.file.objectKey, { size: 1000, contentType: "image/jpeg" });
    await FileRecord.collection.updateOne(
      { _id: lost.file._id },
      { $set: { createdAt: new Date(Date.now() - 2 * 3600_000) } },
    );
    await cleanupStaleFiles();
    expect(store.objects.has(lost.file.objectKey)).toBe(false);
  });

  it("accepts a content type with parameters from storage", async () => {
    const { userId } = await member();
    const { data, file } = await uploaded(userId, {}, false);
    store.objects.set(file.objectKey, { size: 1000, contentType: "Image/JPEG; charset=binary" });
    expect((await confirm(userId, data.fileId)).status).toBe(200);
  });

  it("answers an unknown or malformed id with NOT_FOUND", async () => {
    const { userId } = await member();
    for (const id of [String(new Types.ObjectId()), "nope", "../x"]) {
      const res = await confirm(userId, id);
      expect(res.status, id).toBe(404);
      expect((await errorOf(res)).code).toBe("NOT_FOUND");
    }
  });
});

describe("another wedding's files", () => {
  it("look exactly like missing ones on confirm, download and delete", async () => {
    const a = await member();
    const b = await member();
    const { data, file } = await uploaded(a.userId);
    await confirm(a.userId, data.fileId);
    const missing = String(new Types.ObjectId());
    for (const call of [confirm, download, remove]) {
      const theirs = await call(b.userId, data.fileId);
      const none = await call(b.userId, missing);
      expect(theirs.status).toBe(404);
      expect(await theirs.json()).toEqual(await none.json());
    }
    expect(store.objects.has(file.objectKey)).toBe(true);
    expect(await FileRecord.countDocuments({ _id: data.fileId })).toBe(1);
  });
});

describe("GET /api/files/:id/download-url", () => {
  it("gives a 10-minute link for a ready file only", async () => {
    const { userId } = await member();
    const { data, file } = await uploaded(userId);
    expect((await download(userId, data.fileId)).status).toBe(404); // still pending
    await confirm(userId, data.fileId);
    const res = await download(userId, data.fileId);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      url: `https://storage.test/get/${file.objectKey}`,
      expiresInSeconds: 600,
    });
  });
});

describe("DELETE /api/files/:id", () => {
  it("removes the object and the record and lowers the wedding's use", async () => {
    const { userId, weddingId } = await member();
    const { data, file } = await uploaded(userId);
    await confirm(userId, data.fileId);
    const res = await remove(userId, data.fileId);
    expect(res.status).toBe(204);
    expect(store.objects.has(file.objectKey)).toBe(false);
    expect(await FileRecord.countDocuments({ _id: data.fileId })).toBe(0);
    expect(await used(weddingId)).toBe(0);
  });

  it("keeps the record, marked for retry, and answers 503 when storage fails", async () => {
    const { userId, weddingId } = await member();
    const { data, file } = await uploaded(userId);
    await confirm(userId, data.fileId);
    store.failDeletes = true;
    const res = await remove(userId, data.fileId);
    expect(res.status).toBe(503);
    expect((await errorOf(res)).code).toBe("STORAGE_UNAVAILABLE");
    const saved = (await FileRecord.findById(data.fileId))!;
    expect(saved.deleteFailedAt).toBeInstanceOf(Date);
    expect(store.objects.has(file.objectKey)).toBe(true);
    expect(await used(weddingId)).toBe(1000);
    // A marked file is no longer served, and a retry finishes the job.
    expect((await download(userId, data.fileId)).status).toBe(404);
    store.failDeletes = false;
    expect((await remove(userId, data.fileId)).status).toBe(204);
    expect(await used(weddingId)).toBe(0);
  });
});

describe("cleanupStaleFiles", () => {
  const age = (id: unknown, ms: number) =>
    FileRecord.collection.updateOne(
      { _id: id as never },
      { $set: { createdAt: new Date(Date.now() - ms) } },
    );

  it("removes pending files older than an hour with their objects, and nothing else", async () => {
    const { userId, weddingId } = await member();
    const stale = await uploaded(userId);
    const fresh = await uploaded(userId);
    const ready = await uploaded(userId);
    await confirm(userId, ready.data.fileId);
    await age(stale.file._id, 61 * 60_000);
    await age(fresh.file._id, 59 * 60_000);
    await age(ready.file._id, 5 * 3600_000);
    const out = await cleanupStaleFiles();
    expect(out).toEqual({ removed: 1, failed: 0 });
    expect(await FileRecord.countDocuments({ _id: stale.file._id })).toBe(0);
    expect(store.objects.has(stale.file.objectKey)).toBe(false);
    expect(
      await FileRecord.countDocuments({ _id: { $in: [fresh.file._id, ready.file._id] } }),
    ).toBe(2);
    expect(store.objects.has(ready.file.objectKey)).toBe(true);
    expect(await used(weddingId)).toBe(1000);
  });

  it("removes a confirmed cover nobody set within a day, but not an attached one", async () => {
    const { userId, weddingId } = await member();
    const loose = await uploaded(userId, { purpose: "cover" });
    const used = await uploaded(userId, { purpose: "cover" });
    await confirm(userId, loose.data.fileId);
    await confirm(userId, used.data.fileId);
    await FileRecord.updateOne({ _id: used.file._id }, { $set: { attachedAt: new Date() } });
    const old = { $set: { confirmedAt: new Date(Date.now() - 25 * 3600_000) } };
    await FileRecord.collection.updateOne({ _id: loose.file._id as never }, old);
    await FileRecord.collection.updateOne({ _id: used.file._id as never }, old);
    expect(await cleanupStaleFiles()).toEqual({ removed: 1, failed: 0 });
    expect(await FileRecord.countDocuments({ _id: loose.file._id })).toBe(0);
    expect(store.objects.has(loose.file.objectKey)).toBe(false);
    expect(await FileRecord.countDocuments({ _id: used.file._id })).toBe(1);
    expect(await Wedding.findById(weddingId).then((w) => w!.storageUsedBytes)).toBe(1000);
  });

  it("keeps a record whose object can't be deleted and retries it next time", async () => {
    const { userId } = await member();
    const stale = await uploaded(userId);
    await age(stale.file._id, 2 * 3600_000);
    store.failDeletes = true;
    expect(await cleanupStaleFiles()).toEqual({ removed: 0, failed: 1 });
    expect(await FileRecord.countDocuments({ _id: stale.file._id })).toBe(1);
    store.failDeletes = false;
    expect(await cleanupStaleFiles()).toEqual({ removed: 1, failed: 0 });
  });

  it("finishes a ready file whose user delete had failed", async () => {
    const { userId, weddingId } = await member();
    const { data } = await uploaded(userId);
    await confirm(userId, data.fileId);
    store.failDeletes = true;
    await remove(userId, data.fileId);
    store.failDeletes = false;
    expect(await cleanupStaleFiles()).toEqual({ removed: 1, failed: 0 });
    expect(await used(weddingId)).toBe(0);
  });
});

describe("deleting a wedding", () => {
  const dropWedding = async (userId: string, weddingId: unknown) => {
    const slug = (await Wedding.findById(weddingId))!.slug;
    return send(deleteWeddingRoute, "/api/wedding", {
      method: "DELETE",
      userId,
      body: { confirmSlug: slug },
    });
  };

  it("removes the files' records and every stored object under the wedding's folder", async () => {
    const a = await member();
    const b = await member();
    const mine = await uploaded(a.userId);
    await confirm(a.userId, mine.data.fileId);
    await uploaded(a.userId); // pending
    const theirs = await uploaded(b.userId);
    expect((await dropWedding(a.userId, a.weddingId)).status).toBe(204);
    expect(store.prefixDeletes).toEqual([`local/weddings/${a.weddingId}/`]);
    expect(await FileRecord.countDocuments({ weddingId: a.weddingId })).toBe(0);
    expect(store.objects.has(mine.file.objectKey)).toBe(false);
    // The other wedding is untouched.
    expect(await FileRecord.countDocuments({ weddingId: b.weddingId })).toBe(1);
    expect(store.objects.has(theirs.file.objectKey)).toBe(true);
  });

  it("stops with a safe error and deletes nothing when storage fails", async () => {
    const a = await member();
    await uploaded(a.userId);
    store.failDeletes = true;
    const res = await dropWedding(a.userId, a.weddingId);
    expect(res.status).toBe(503);
    expect((await errorOf(res)).code).toBe("STORAGE_UNAVAILABLE");
    expect(await Wedding.countDocuments({ _id: a.weddingId })).toBe(1);
    expect(await FileRecord.countDocuments({ weddingId: a.weddingId })).toBe(1);
  });

  it("clears the wedding's folder even when it has no file records (stray objects)", async () => {
    const a = await member();
    store.configured = true;
    expect((await dropWedding(a.userId, a.weddingId)).status).toBe(204);
    expect(store.prefixDeletes).toEqual([`local/weddings/${a.weddingId}/`]);
  });

  it("never calls storage for a wedding with no files when storage isn't set up", async () => {
    const a = await member();
    expect((await dropWedding(a.userId, a.weddingId)).status).toBe(204);
    expect(store.prefixDeletes).toEqual([]);
  });

  it("does not touch storage when the confirmation address is wrong", async () => {
    const a = await member();
    await uploaded(a.userId);
    const res = await send(deleteWeddingRoute, "/api/wedding", {
      method: "DELETE",
      userId: a.userId,
      body: { confirmSlug: "not-it" },
    });
    expect(res.status).toBe(400);
    expect(store.prefixDeletes).toEqual([]);
  });
});

describe("races", () => {
  it("deleting a ready file twice lowers the counter once", async () => {
    const { userId, weddingId } = await member();
    const one = await uploaded(userId);
    const two = await uploaded(userId);
    await confirm(userId, one.data.fileId);
    await confirm(userId, two.data.fileId);
    expect(await used(weddingId)).toBe(2000);
    const results = await Promise.all([
      remove(userId, one.data.fileId),
      remove(userId, one.data.fileId),
    ]);
    expect(results.map((r) => r.status).sort()).toContain(204);
    expect(await used(weddingId)).toBe(1000);
    // A user delete racing the cleanup of a marked file also counts once.
    store.failDeletes = true;
    await remove(userId, two.data.fileId);
    store.failDeletes = false;
    await Promise.all([remove(userId, two.data.fileId), cleanupStaleFiles()]);
    expect(await used(weddingId)).toBe(0);
  });

  it("a delete that starts on a pending file stops it from being confirmed or leaking quota", async () => {
    const { userId, weddingId } = await member();
    const { data } = await uploaded(userId);
    store.failDeletes = true;
    await remove(userId, data.fileId); // claimed, storage refused
    store.failDeletes = false;
    expect((await confirm(userId, data.fileId)).status).toBe(404);
    expect(await used(weddingId)).toBe(0);
    await cleanupStaleFiles();
    expect(await FileRecord.countDocuments({ _id: data.fileId })).toBe(0);
    expect(await used(weddingId)).toBe(0);
  });

  it("the cleanup skips a stale pending file that was confirmed meanwhile", async () => {
    const { userId, weddingId } = await member();
    const { data, file } = await uploaded(userId);
    await FileRecord.collection.updateOne(
      { _id: file._id },
      { $set: { createdAt: new Date(Date.now() - 2 * 3600_000) } },
    );
    await confirm(userId, data.fileId);
    expect(await cleanupStaleFiles()).toEqual({ removed: 0, failed: 0 });
    expect(store.objects.has(file.objectKey)).toBe(true);
    expect(await used(weddingId)).toBe(1000);
  });

  it("a burst of upload links near the cap can't pass it", async () => {
    vi.stubEnv("STORAGE_WEDDING_CAP_BYTES", "3000");
    const { userId, weddingId } = await member();
    const results = await Promise.all(
      Array.from({ length: 6 }, () => ask(userId, { sizeBytes: 1000 })),
    );
    const ok = results.filter((r) => r.status === 201).length;
    expect(ok).toBeLessThanOrEqual(3);
    expect(await FileRecord.countDocuments({ weddingId })).toBe(ok);
  });
});

describe("permissions", () => {
  it("every route needs a session and a wedding, and works for Admin and Manager", async () => {
    const admin = await member("admin");
    const mgr = await createMember("manager", undefined, admin.weddingId);
    const loner = String((await createUser("loner", "loner@example.com"))._id);
    const { data } = await uploaded(admin.userId);
    const calls: [unknown, string, string, unknown?][] = [
      [uploadUrlRoute, "POST", "/api/files/upload-url", body()],
      [confirmRoute, "POST", `/api/files/${data.fileId}/confirm`, {}],
      [downloadRoute, "GET", `/api/files/${data.fileId}/download-url`],
      [deleteFileRoute, "DELETE", `/api/files/${data.fileId}`],
    ];
    for (const [route, method, path, payload] of calls) {
      const none = await send(route, path, { method, body: payload }, data.fileId);
      expect(none.status, `${method} ${path}`).toBe(401);
      const noWedding = await send(
        route,
        path,
        { method, body: payload, userId: loner },
        data.fileId,
      );
      expect(noWedding.status, `${method} ${path}`).toBe(403);
      expect((await errorOf(noWedding)).code).toBe("NO_WORKSPACE");
      if (method !== "GET") {
        const bad = await send(
          route,
          path,
          { method, body: payload, userId: admin.userId, origin: "https://evil.example" },
          data.fileId,
        );
        expect(bad.status, `${method} ${path}`).toBe(403);
      }
    }
    expect((await ask(String(mgr.user._id))).status).toBe(201);
    expect((await confirm(String(mgr.user._id), data.fileId)).status).toBe(200);
    expect((await download(String(mgr.user._id), data.fileId)).status).toBe(200);
    expect((await remove(String(mgr.user._id), data.fileId)).status).toBe(204);
  });

  it("refuses a removed member", async () => {
    const { userId, weddingId } = await member();
    const { Membership } = await import("@/modules/members/model");
    await Membership.updateOne({ weddingId }, { status: "removed", removedAt: new Date() });
    expect((await ask(userId)).status).toBe(403);
  });

  it("ApiError for storage carries a fixed message", () => {
    expect(new ApiError("STORAGE_UNAVAILABLE").message).not.toMatch(/bucket|endpoint|key/i);
  });
});
