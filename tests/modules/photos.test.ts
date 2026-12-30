import mongoose, { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE as deleteEventRoute } from "@/app/api/events/[id]/route";
import { GET as impactRoute } from "@/app/api/events/[id]/delete-impact/route";
import { POST as createEventRoute } from "@/app/api/events/route";
import { DELETE as fileDelete } from "@/app/api/files/[id]/route";
import { GET as photoImageThumb } from "@/app/api/public/photos/[publicKey]/thumb/route";
import { GET as photoImageFull } from "@/app/api/public/photos/[publicKey]/full/route";
import { POST as confirmRoute } from "@/app/api/public/upload/[token]/confirm/route";
import { GET as infoRoute } from "@/app/api/public/upload/[token]/route";
import { POST as signRoute } from "@/app/api/public/upload/[token]/sign/route";
import { GET as galleryRoute } from "@/app/api/public/w/[slug]/photos/route";
import { GET as publicSiteRoute } from "@/app/api/public/w/[slug]/route";
import { DELETE as deleteWeddingRoute } from "@/app/api/wedding/route";
import { PATCH as websitePatch } from "@/app/api/wedding/website/route";
import { PATCH as photoPatch, DELETE as photoDelete } from "@/app/api/photos/[id]/route";
import { POST as bulkRoute } from "@/app/api/photos/bulk/route";
import { GET as downloadRoute } from "@/app/api/photos/[id]/download/route";
import { GET as exportRoute } from "@/app/api/photos/export-list/route";
import { GET as photosList } from "@/app/api/photos/route";
import { PATCH as qrPatch } from "@/app/api/qr-codes/[id]/route";
import { GET as qrList } from "@/app/api/qr-codes/route";
import { RateLimit } from "@/lib/rate-limit";
import { storageCapBytes } from "@/lib/env";
import { generateToken, hashToken, encryptToken } from "@/lib/tokens";
import { Event } from "@/modules/events/model";
import { cleanupStaleFiles } from "@/modules/files/cleanup";
import { FileRecord } from "@/modules/files/model";
import { Photo } from "@/modules/photos/model";
import { uploaderNameField } from "@/modules/photos/schema";
import { ensureQrCodes } from "@/modules/qr/service";
import { QrCode } from "@/modules/qr/model";
import { Wedding } from "@/modules/weddings/model";
import { createMember, emptyDb, request, resetDb } from "../helpers";

// The storage layer is replaced by an in-memory fake: no network, no real bucket.
const store = vi.hoisted(() => ({
  objects: new Map<string, { size: number; contentType: string; bytes?: Uint8Array }>(),
  failDeletes: false,
  ttls: [] as number[],
  onHead: undefined as undefined | (() => Promise<void>),
  deleteCalls: 0,
}));
const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16]);
vi.mock("@/lib/storage", async () => {
  const { ApiError } = await import("@/lib/errors");
  return {
    UPLOAD_URL_TTL_SECONDS: 300,
    DOWNLOAD_URL_TTL_SECONDS: 600,
    createUploadUrl: async (key: string, contentType: string) => ({
      url: `https://storage.test/put/${key}`,
      headers: { "Content-Type": contentType },
    }),
    createDownloadUrl: async (key: string, ttl = 600, name?: string) => {
      store.ttls.push(ttl);
      return `https://storage.test/get/${key}?ttl=${ttl}${name ? `&name=${name}` : ""}`;
    },
    headObject: async (key: string) => {
      await store.onHead?.();
      return store.objects.get(key) ?? null;
    },
    getObjectRange: async (key: string) => {
      const o = store.objects.get(key);
      return o ? (o.bytes ?? JPEG_BYTES) : null;
    },
    getObjectBytes: async (key: string) => (store.objects.has(key) ? JPEG_BYTES : null),
    deleteObject: async (key: string) => {
      store.deleteCalls++;
      if (store.failDeletes) throw new ApiError("STORAGE_UNAVAILABLE");
      store.objects.delete(key);
    },
    storageConfigured: () => true,
    deletePrefix: async (prefix: string) => {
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
  store.onHead = undefined;
  store.deleteCalls = 0;
  store.ttls.length = 0;
  vi.unstubAllEnvs();
});
afterAll(() => mongoose.disconnect());

type Route = (req: never, ctx: never) => Promise<Response>;
type Options = Parameters<typeof request>[1];
const send = async (route: unknown, path: string, options: Options = {}, params: object = {}) =>
  (route as Route)(
    (await request(path, options)) as never,
    { params: Promise.resolve(params) } as never,
  );
const errorOf = async (res: Response) =>
  (await res.json()).error as { code: string; message: string; fields?: Record<string, string> };

let ipCounter = 10;
const nextIp = () => `203.0.113.${ipCounter++}`;

async function setup() {
  const m = await createMember("admin");
  const manager = await createMember("manager", undefined, m.weddingId);
  const userId = String(m.user._id);
  await ensureQrCodes(m.weddingId);
  return { userId, managerId: String(manager.user._id), weddingId: m.weddingId };
}

async function addEvent(userId: string, name = "Reception", date = "2027-02-14") {
  const res = await send(createEventRoute, "/api/events", {
    method: "POST",
    userId,
    body: { name, type: "Reception", date, time: "19:00", venueName: "Hall" },
  });
  expect(res.status).toBe(201);
  return (await res.json()).event.id as string;
}

/** The token of a code, read from the admin list's upload address. */
async function tokenOf(userId: string, eventId: string | null) {
  const list = await (await send(qrList, "/api/qr-codes", { userId })).json();
  const item = list.items.find((i: { eventId: string | null }) => i.eventId === eventId);
  return { token: item.uploadUrl.split("/u/")[1] as string, id: item.id as string };
}

const info = (token: string, ip = nextIp()) =>
  send(infoRoute, `/api/public/upload/${token}`, { ip }, { token });
const sign = (token: string, body: unknown, ip = nextIp()) =>
  send(signRoute, `/api/public/upload/${token}/sign`, { method: "POST", body, ip }, { token });
const confirm = (token: string, body: unknown, ip = nextIp()) =>
  send(
    confirmRoute,
    `/api/public/upload/${token}/confirm`,
    { method: "POST", body, ip },
    { token },
  );

type Signed = { ticket: string; image: { url: string }; thumb: { url: string } };
const keyOf = (url: string) => url.replace("https://storage.test/put/", "");

/** Signs `count` photos and "uploads" both objects, as the browser would. */
async function uploadPhotos(
  token: string,
  count = 1,
  opts: { eventId?: string; imageSize?: number; thumbSize?: number; put?: boolean } = {},
) {
  const res = await sign(token, { count, ...(opts.eventId ? { eventId: opts.eventId } : {}) });
  expect(res.status).toBe(200);
  const { uploads } = (await res.json()) as { uploads: Signed[] };
  if (opts.put !== false) {
    for (const u of uploads) {
      store.objects.set(keyOf(u.image.url), {
        size: opts.imageSize ?? 2000,
        contentType: "image/jpeg",
      });
      store.objects.set(keyOf(u.thumb.url), {
        size: opts.thumbSize ?? 500,
        contentType: "image/jpeg",
      });
    }
  }
  return uploads;
}
const asConfirm = (uploads: Signed[]) =>
  uploads.map((u) => ({ ticket: u.ticket, width: 2000, height: 1500 }));

/** One saved photo, through the real routes. */
async function savedPhoto(token: string, opts: Parameters<typeof uploadPhotos>[2] = {}) {
  const uploads = await uploadPhotos(token, 1, opts);
  const res = await confirm(token, { photos: asConfirm(uploads), uploaderName: "Kiran" });
  expect((await res.json()).results).toEqual([{ ok: true }]);
  return uploads[0]!;
}

const used = async (weddingId: unknown) => (await Wedding.findById(weddingId))!.storageUsedBytes;

describe("QR codes", () => {
  it("are made once per wedding and per event, with long random tokens", async () => {
    const { userId, weddingId } = await setup();
    const eventId = await addEvent(userId);
    await Promise.all([
      ensureQrCodes(weddingId),
      ensureQrCodes(weddingId),
      ensureQrCodes(weddingId),
    ]);
    const codes = await QrCode.find({ weddingId }).select("+tokenHash +tokenEnc").lean();
    expect(codes).toHaveLength(2);
    expect(codes.filter((c) => !c.eventId)).toHaveLength(1);
    expect(codes.filter((c) => String(c.eventId) === eventId)).toHaveLength(1);
    const list = await (await send(qrList, "/api/qr-codes", { userId })).json();
    for (const i of list.items) expect(i.uploadUrl).toMatch(/\/u\/[A-Za-z0-9_-]{43}$/);
    expect(list.items.map((i: { label: string }) => i.label)).toEqual([
      "Whole wedding",
      "Reception",
    ]);
  });

  it("are made on first read for a wedding and an event that had none", async () => {
    const m = await createMember("admin");
    const userId = String(m.user._id);
    await Event.create({
      weddingId: m.weddingId,
      name: "Old event",
      type: "Reception",
      date: "2027-02-14",
      time: "19:00",
      venueName: "Hall",
    });
    expect(await QrCode.countDocuments({ weddingId: m.weddingId })).toBe(0);
    const list = await (await send(qrList, "/api/qr-codes", { userId })).json();
    expect(list.items).toHaveLength(2);
  });

  it("cannot be doubled by the unique index", async () => {
    const { weddingId } = await setup();
    const t = generateToken();
    await expect(
      QrCode.create({
        weddingId,
        label: "Whole wedding",
        tokenHash: hashToken(t),
        tokenEnc: encryptToken(t),
      }),
    ).rejects.toThrow(/duplicate key/i);
  });

  it("lists photo counts, storage used and the cap", async () => {
    const { userId, weddingId } = await setup();
    const { token } = await tokenOf(userId, null);
    await savedPhoto(token);
    const list = await (await send(qrList, "/api/qr-codes", { userId })).json();
    expect(list.items[0].photoCount).toBe(1);
    expect(list.storage).toEqual({
      usedBytes: 2500,
      capBytes: storageCapBytes(),
      photoCount: 1,
    });
    expect(await used(weddingId)).toBe(2500);
  });

  it("counts the whole-wedding row as every photo and an event row as the photos in that event", async () => {
    const { userId } = await setup();
    const eventId = await addEvent(userId);
    const whole = (await tokenOf(userId, null)).token;
    const event = (await tokenOf(userId, eventId)).token;
    await savedPhoto(whole); // no event
    await savedPhoto(whole, { eventId }); // a guest on the whole-wedding code chose the event
    await savedPhoto(event); // through the event's own code
    const list = await (await send(qrList, "/api/qr-codes", { userId })).json();
    expect(list.items.map((i: { photoCount: number }) => i.photoCount)).toEqual([3, 2]);
    expect(list.storage.photoCount).toBe(3);
    const code = list.items[1];
    const res = await send(
      qrPatch,
      `/api/qr-codes/${code.id}`,
      {
        method: "PATCH",
        userId,
        body: { uploadsOpen: false },
      },
      { id: code.id },
    );
    expect((await res.json()).qrCode.photoCount).toBe(2);
  });

  it("has a 5 GiB cap unless configured", () => {
    expect(storageCapBytes()).toBe(5 * 1024 ** 3);
  });

  it("can be switched off and on by an Admin and a Manager, and never by another wedding", async () => {
    const a = await setup();
    const { id } = await tokenOf(a.userId, null);
    for (const who of [a.userId, a.managerId]) {
      const off = await send(
        qrPatch,
        `/api/qr-codes/${id}`,
        { method: "PATCH", userId: who, body: { uploadsOpen: false } },
        { id },
      );
      expect(off.status).toBe(200);
      expect((await off.json()).qrCode.uploadsOpen).toBe(false);
    }
    const other = await setup();
    const res = await send(
      qrPatch,
      `/api/qr-codes/${id}`,
      { method: "PATCH", userId: other.userId, body: { uploadsOpen: true } },
      { id },
    );
    expect(res.status).toBe(404);
    expect((await QrCode.findById(id))!.uploadsEnabled).toBe(false);
    const bad = await send(
      qrPatch,
      `/api/qr-codes/${id}`,
      { method: "PATCH", userId: a.userId, body: { uploadsOpen: "yes" } },
      { id },
    );
    expect(bad.status).toBe(400);
  });

  it("needs a session on both routes", async () => {
    const { id } = await tokenOf((await setup()).userId, null);
    expect((await send(qrList, "/api/qr-codes")).status).toBe(401);
    const res = await send(
      qrPatch,
      `/api/qr-codes/${id}`,
      { method: "PATCH", body: { uploadsOpen: false } },
      { id },
    );
    expect(res.status).toBe(401);
  });
});

describe("the upload page's details", () => {
  it("answers an unknown, malformed and deleted token with the same 404", async () => {
    const { userId } = await setup();
    const eventId = await addEvent(userId);
    const { token: deleted } = await tokenOf(userId, eventId);
    await send(
      deleteEventRoute,
      `/api/events/${eventId}`,
      { method: "DELETE", userId },
      { id: eventId },
    );
    const answers: [number, string][] = [];
    for (const t of [generateToken(), "short", "a".repeat(43) + "!", deleted]) {
      const res = await info(t);
      answers.push([res.status, await res.text()]);
    }
    expect(new Set(answers.map((a) => a[0]))).toEqual(new Set([404]));
    expect(new Set(answers.map((a) => a[1])).size).toBe(1);
    expect(JSON.parse(answers[0]![1]!).error.code).toBe("LINK_NOT_FOUND");
  });

  it("slows an address that keeps trying unknown links, but not a working one", async () => {
    const { userId } = await setup();
    const { token } = await tokenOf(userId, null);
    const ip = "198.51.100.7";
    for (let i = 0; i < 20; i++) expect((await info(generateToken(), ip)).status).toBe(404);
    expect((await info(generateToken(), ip)).status).toBe(429);
    expect((await info(token, ip)).status).toBe(200);
  });

  it("shows the whole-wedding code's events and the event code's event", async () => {
    const { userId } = await setup();
    const eventId = await addEvent(userId, "Sangeet", "2027-02-13");
    await addEvent(userId, "Reception", "2027-02-14");
    const whole = await (await info((await tokenOf(userId, null)).token)).json();
    expect(whole).toEqual({
      couple: { brideName: "Priya", groomName: "Ravi" },
      uploadsOpen: true,
      target: {
        kind: "wedding",
        weddingDate: "2027-02-14",
        events: [
          { id: eventId, name: "Sangeet", date: "2027-02-13" },
          { id: expect.any(String), name: "Reception", date: "2027-02-14" },
        ],
      },
      limits: { maxPhotos: 50, maxImageBytes: 5242880, maxThumbBytes: 153600 },
      gallery: null,
    });
    const one = await (await info((await tokenOf(userId, eventId)).token)).json();
    expect(one.target).toEqual({ kind: "event", name: "Sangeet", date: "2027-02-13" });
  });

  it("gives the gallery link only for a published website with the gallery on", async () => {
    const { userId, weddingId } = await setup();
    const { token } = await tokenOf(userId, null);
    await Wedding.updateOne({ _id: weddingId }, { slug: "priya-and-ravi", galleryEnabled: true });
    expect((await (await info(token)).json()).gallery).toBeNull();
    await Wedding.updateOne({ _id: weddingId }, { websitePublished: true });
    expect((await (await info(token)).json()).gallery).toEqual({ slug: "priya-and-ravi" });
    await Wedding.updateOne({ _id: weddingId }, { galleryEnabled: false });
    expect((await (await info(token)).json()).gallery).toBeNull();
  });

  it("answers 200 with no form data when uploads are off", async () => {
    const { userId } = await setup();
    const { token, id } = await tokenOf(userId, null);
    await QrCode.updateOne({ _id: id }, { uploadsEnabled: false });
    const res = await info(token);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      couple: { brideName: "Priya", groomName: "Ravi" },
      uploadsOpen: false,
    });
  });

  it("never returns ids of the wedding, keys or private data", async () => {
    const { userId, weddingId } = await setup();
    await addEvent(userId);
    const text = await (await info((await tokenOf(userId, null)).token)).text();
    expect(text).not.toContain(String(weddingId));
    expect(text).not.toMatch(/tokenHash|objectKey|weddings\//);
  });

  it("sends no cookie, no CORS header and says noindex", async () => {
    const { userId } = await setup();
    const res = await info((await tokenOf(userId, null)).token);
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
    expect(res.headers.get("x-robots-tag")).toMatch(/noindex/);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});

describe("signing", () => {
  it("returns two JPEG upload links and a ticket per photo, and records pending files", async () => {
    const { userId, weddingId } = await setup();
    const { token } = await tokenOf(userId, null);
    const res = await sign(token, { count: 3 });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.expiresIn).toBe(300);
    expect(body.uploads).toHaveLength(3);
    for (const u of body.uploads) {
      expect(u.image.headers).toEqual({ "Content-Type": "image/jpeg" });
      expect(u.thumb.headers).toEqual({ "Content-Type": "image/jpeg" });
      expect(u.ticket).toMatch(/^[A-Za-z0-9_-]+$/);
      // The ticket reveals no id and no key.
      expect(u.ticket).not.toContain(String(weddingId));
    }
    const files = await FileRecord.find({ weddingId }).lean();
    expect(files).toHaveLength(6);
    expect(files.every((f) => f.status === "pending" && !f.uploadedBy)).toBe(true);
    expect(files.filter((f) => f.purpose === "photo")).toHaveLength(3);
    expect(files.filter((f) => f.purpose === "photo-thumb")).toHaveLength(3);
    expect(files.every((f) => f.objectKey.endsWith(".jpg"))).toBe(true);
  });

  it("refuses a count that is not 1 to 50", async () => {
    const { userId } = await setup();
    const { token } = await tokenOf(userId, null);
    for (const count of [0, 51, -1, 1.5, "3", null, undefined]) {
      const res = await sign(token, { count });
      expect(res.status).toBe(400);
      expect(Object.keys((await errorOf(res)).fields!)).toEqual(["count"]);
    }
    expect((await sign(token, { count: 50 })).status).toBe(200);
  });

  it("refuses when uploads are off", async () => {
    const { userId } = await setup();
    const { token, id } = await tokenOf(userId, null);
    await QrCode.updateOne({ _id: id }, { uploadsEnabled: false });
    const res = await sign(token, { count: 1 });
    expect(res.status).toBe(403);
    expect((await errorOf(res)).code).toBe("UPLOADS_OFF");
  });

  it("allows eventId on the whole-wedding code only, and only for an event of this wedding", async () => {
    const a = await setup();
    const b = await setup();
    const eventId = await addEvent(a.userId);
    const foreign = await addEvent(b.userId, "Theirs");
    const whole = (await tokenOf(a.userId, null)).token;
    const onEvent = (await tokenOf(a.userId, eventId)).token;

    expect((await sign(whole, { count: 1, eventId })).status).toBe(200);
    for (const [token, id] of [
      [whole, foreign],
      [whole, new Types.ObjectId().toHexString()],
      [whole, "not-an-id"],
      [onEvent, eventId],
    ] as const) {
      const res = await sign(token, { count: 1, eventId: id });
      expect(res.status).toBe(400);
      expect(Object.keys((await errorOf(res)).fields!)).toEqual(["eventId"]);
    }
  });

  it("refuses when the wedding's storage would pass its cap, counting pending files", async () => {
    vi.stubEnv("STORAGE_WEDDING_CAP_BYTES", String(6 * 1024 * 1024));
    const { userId } = await setup();
    const { token } = await tokenOf(userId, null);
    expect((await sign(token, { count: 1 })).status).toBe(200);
    // One photo can use 5 MB and its thumbnail 150 KB; a second would pass 6 MB.
    const res = await sign(token, { count: 1 });
    expect(res.status).toBe(409);
    expect((await errorOf(res)).code).toBe("STORAGE_FULL");
    expect(await FileRecord.countDocuments()).toBe(2);
  });

  it("gives the rate-limit places back when the storage cap refuses the request", async () => {
    vi.stubEnv("STORAGE_WEDDING_CAP_BYTES", String(1024 * 1024));
    const { userId } = await setup();
    const { token } = await tokenOf(userId, null);
    const ip = "192.0.2.55";
    // 25 refusals from one address would pass the 15-per-10-minutes limit if each kept its place.
    for (let i = 0; i < 25; i++) {
      const res = await sign(token, { count: 1 }, ip);
      expect(res.status).toBe(409);
      expect((await errorOf(res)).code).toBe("STORAGE_FULL");
    }
  });

  it("cannot be passed by a burst of requests", async () => {
    vi.stubEnv("STORAGE_WEDDING_CAP_BYTES", String(11 * 1024 * 1024));
    const { userId } = await setup();
    const { token } = await tokenOf(userId, null);
    const results = await Promise.all(Array.from({ length: 4 }, () => sign(token, { count: 1 })));
    // Requests that race past the first check all see each other at the second one, so near the
    // cap they may all be refused together (and retried), but never more than fit are let through.
    const ok = results.filter((r) => r.status === 200).length;
    expect(ok).toBeLessThanOrEqual(2);
    for (const r of results.filter((r) => r.status !== 200)) {
      expect((await errorOf(r)).code).toBe("STORAGE_FULL");
    }
    const pending = await FileRecord.aggregate([
      { $group: { _id: null, n: { $sum: "$sizeBytes" } } },
    ]);
    expect(pending[0]?.n ?? 0).toBeLessThanOrEqual(11 * 1024 * 1024);
    expect(await FileRecord.countDocuments()).toBe(ok * 2);
  });

  it("limits requests per address, per code and per wedding, with Retry-After and a gentle message", async () => {
    const { userId } = await setup();
    const { token } = await tokenOf(userId, null);
    const ip = "192.0.2.50";
    for (let i = 0; i < 15; i++) expect((await sign(token, { count: 1 }, ip)).status).toBe(200);
    const slow = await sign(token, { count: 1 }, ip);
    expect(slow.status).toBe(429);
    expect(Number(slow.headers.get("retry-after"))).toBeGreaterThan(0);
    const e = await errorOf(slow);
    expect(e.code).toBe("UPLOADS_BUSY");
    expect(e.message).toMatch(/wait a minute/i);
    // Another address is fine until the code's own limit (40 an hour) is reached.
    for (let i = 0; i < 25; i++) expect((await sign(token, { count: 1 })).status).toBe(200);
    const code = await sign(token, { count: 1 });
    expect(code.status).toBe(429);
    expect((await errorOf(code)).code).toBe("UPLOADS_BUSY");
  });

  it("limits the photos signed for one wedding in an hour", async () => {
    const { userId, weddingId } = await setup();
    const { token } = await tokenOf(userId, null);
    const docs = Array.from({ length: 1480 }, () => ({
      weddingId,
      purpose: "photo" as const,
      objectKey: `local/weddings/${weddingId}/photos/${new Types.ObjectId()}.jpg`,
      contentType: "image/jpeg",
      sizeBytes: 1,
      status: "ready" as const,
    }));
    await FileRecord.insertMany(docs);
    const res = await sign(token, { count: 30 });
    expect(res.status).toBe(429);
    expect((await errorOf(res)).code).toBe("UPLOADS_BUSY");
  });

  it("counts rate limits only in the limiter's own collection and stores no address on files", async () => {
    const { userId, weddingId } = await setup();
    const { token } = await tokenOf(userId, null);
    await sign(token, { count: 1 }, "192.0.2.99");
    const raw = JSON.stringify(await FileRecord.find({ weddingId }).lean());
    expect(raw).not.toContain("192.0.2.99");
    expect(await RateLimit.countDocuments({ key: /^upload-sign:ip:192\.0\.2\.99$/ })).toBe(1);
  });
});

describe("confirming", () => {
  it("saves the photos, marks both files ready and attached, and counts their bytes once", async () => {
    const { userId, weddingId } = await setup();
    const eventId = await addEvent(userId);
    const { token, id: qrId } = await tokenOf(userId, null);
    const uploads = await uploadPhotos(token, 2, { eventId });
    const res = await confirm(token, { photos: asConfirm(uploads), uploaderName: "  Kiran  " });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ results: [{ ok: true }, { ok: true }] });
    const photos = await Photo.find({ weddingId }).lean();
    expect(photos).toHaveLength(2);
    expect(photos[0]).toMatchObject({
      uploaderName: "Kiran",
      hidden: false,
      width: 2000,
      height: 1500,
    });
    expect(String(photos[0]!.eventId)).toBe(eventId);
    expect(String(photos[0]!.qrCodeId)).toBe(qrId);
    expect(photos[0]!.publicKey).toMatch(/^[A-Za-z0-9_-]{24}$/);
    const files = await FileRecord.find({ weddingId }).lean();
    expect(files.every((f) => f.status === "ready" && f.attachedAt)).toBe(true);
    expect(await used(weddingId)).toBe(2 * (2000 + 500));
  });

  it("keeps the event of an event code and none for a whole-wedding upload without a choice", async () => {
    const { userId, weddingId } = await setup();
    const eventId = await addEvent(userId);
    await savedPhoto((await tokenOf(userId, eventId)).token);
    await savedPhoto((await tokenOf(userId, null)).token);
    const photos = await Photo.find({ weddingId }).sort({ createdAt: 1 }).lean();
    expect(String(photos[0]!.eventId)).toBe(eventId);
    expect(photos[1]!.eventId).toBeUndefined();
  });

  it("is safe to repeat: a retried confirm succeeds and counts nothing twice", async () => {
    const { userId, weddingId } = await setup();
    const { token } = await tokenOf(userId, null);
    const uploads = await uploadPhotos(token, 2);
    const body = { photos: asConfirm(uploads) };
    expect((await (await confirm(token, body)).json()).results).toEqual([
      { ok: true },
      { ok: true },
    ]);
    expect((await (await confirm(token, body)).json()).results).toEqual([
      { ok: true },
      { ok: true },
    ]);
    await Promise.all([confirm(token, body), confirm(token, body)]);
    expect(await Photo.countDocuments({ weddingId })).toBe(2);
    expect(await used(weddingId)).toBe(5000);
  });

  it("reports each photo on its own, in order", async () => {
    const { userId, weddingId } = await setup();
    const { token } = await tokenOf(userId, null);
    const uploads = await uploadPhotos(token, 3);
    // The second one never arrived.
    store.objects.delete(keyOf(uploads[1]!.thumb.url));
    const res = await confirm(token, { photos: asConfirm(uploads) });
    expect((await res.json()).results).toEqual([
      { ok: true },
      { ok: false, code: "FILE_NOT_UPLOADED" },
      { ok: true },
    ]);
    expect(await Photo.countDocuments({ weddingId })).toBe(2);
    // It can still arrive and be confirmed again.
    store.objects.set(keyOf(uploads[1]!.thumb.url), { size: 500, contentType: "image/jpeg" });
    const again = await confirm(token, { photos: asConfirm([uploads[1]!]) });
    expect((await again.json()).results).toEqual([{ ok: true }]);
  });

  it("rejects a file that is not a JPEG by its first bytes, and marks and removes it", async () => {
    const { userId, weddingId } = await setup();
    const { token } = await tokenOf(userId, null);
    const uploads = await uploadPhotos(token, 1);
    const key = keyOf(uploads[0]!.image.url);
    store.objects.set(key, {
      size: 2000,
      contentType: "image/jpeg",
      bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
    });
    const res = await confirm(token, { photos: asConfirm(uploads) });
    expect((await res.json()).results).toEqual([{ ok: false, code: "FILE_NOT_UPLOADED" }]);
    expect(await Photo.countDocuments()).toBe(0);
    // Marked, then removed from storage and from the records right away.
    expect(store.objects.has(key)).toBe(false);
    expect(await FileRecord.countDocuments({ weddingId })).toBe(0);
    expect(await used(weddingId)).toBe(0);
  });

  it("rejects a wrong content type, an oversize image and an oversize thumbnail", async () => {
    const { userId, weddingId } = await setup();
    const { token } = await tokenOf(userId, null);

    const wrongType = await uploadPhotos(token, 1);
    store.objects.set(keyOf(wrongType[0]!.image.url), { size: 2000, contentType: "image/png" });
    expect((await (await confirm(token, { photos: asConfirm(wrongType) })).json()).results).toEqual(
      [{ ok: false, code: "FILE_TYPE_NOT_ALLOWED" }],
    );

    const bigImage = await uploadPhotos(token, 1, { imageSize: 5 * 1024 * 1024 + 1 });
    expect((await (await confirm(token, { photos: asConfirm(bigImage) })).json()).results).toEqual([
      { ok: false, code: "FILE_TOO_LARGE" },
    ]);

    const bigThumb = await uploadPhotos(token, 1, { thumbSize: 150 * 1024 + 1 });
    expect((await (await confirm(token, { photos: asConfirm(bigThumb) })).json()).results).toEqual([
      { ok: false, code: "FILE_TOO_LARGE" },
    ]);
    expect(await Photo.countDocuments({ weddingId })).toBe(0);
    expect(store.objects.size).toBe(0);
  });

  it("rejects a tampered ticket, one from another code, an expired one and a made-up one", async () => {
    const { userId, weddingId } = await setup();
    const eventId = await addEvent(userId);
    const whole = (await tokenOf(userId, null)).token;
    const other = (await tokenOf(userId, eventId)).token;
    const uploads = await uploadPhotos(whole, 1);
    const t = uploads[0]!.ticket;
    const flipped = t.slice(0, -2) + (t.endsWith("AA") ? "BB" : "AA");
    const bad = async (token: string, ticket: string) =>
      (await (await confirm(token, { photos: [{ ticket, width: 1, height: 1 }] })).json()).results;
    expect(await bad(whole, flipped)).toEqual([{ ok: false, code: "TOKEN_INVALID" }]);
    expect(await bad(whole, "nonsense")).toEqual([{ ok: false, code: "TOKEN_INVALID" }]);
    expect(await bad(other, t)).toEqual([{ ok: false, code: "TOKEN_INVALID" }]);
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 2 * 60 * 60 * 1000 });
    try {
      expect(await bad(whole, t)).toEqual([{ ok: false, code: "TOKEN_INVALID" }]);
    } finally {
      vi.useRealTimers();
    }
    expect(await Photo.countDocuments({ weddingId })).toBe(0);
  });

  it("never saves a ticket of another wedding", async () => {
    const a = await setup();
    const b = await setup();
    const tokenA = (await tokenOf(a.userId, null)).token;
    const tokenB = (await tokenOf(b.userId, null)).token;
    const uploads = await uploadPhotos(tokenA, 1);
    const res = await confirm(tokenB, { photos: asConfirm(uploads) });
    expect((await res.json()).results).toEqual([{ ok: false, code: "TOKEN_INVALID" }]);
    expect(await Photo.countDocuments()).toBe(0);
  });

  it("refuses when uploads are off, and for a deleted event", async () => {
    const { userId } = await setup();
    const eventId = await addEvent(userId);
    const { token, id } = await tokenOf(userId, null);
    const uploads = await uploadPhotos(token, 1, { eventId });
    await Event.deleteOne({ _id: eventId });
    expect((await (await confirm(token, { photos: asConfirm(uploads) })).json()).results).toEqual([
      { ok: false, code: "TOKEN_INVALID" },
    ]);
    await QrCode.updateOne({ _id: id }, { uploadsEnabled: false });
    const res = await confirm(token, { photos: asConfirm(uploads) });
    expect(res.status).toBe(403);
    expect((await errorOf(res)).code).toBe("UPLOADS_OFF");
  });

  it("never saves a photo under an event deleted while it was being confirmed", async () => {
    const { userId, weddingId } = await setup();
    const eventId = await addEvent(userId);
    const { token } = await tokenOf(userId, null);
    const uploads = await uploadPhotos(token, 1, { eventId });
    // The event goes after the first check but before the photo is saved.
    store.onHead = async () => {
      store.onHead = undefined;
      await Event.deleteOne({ _id: eventId });
    };
    const res = await confirm(token, { photos: asConfirm(uploads) });
    expect((await res.json()).results).toEqual([{ ok: false, code: "TOKEN_INVALID" }]);
    expect(await Photo.countDocuments({ weddingId })).toBe(0);
    expect(await used(weddingId)).toBe(0);
    expect(store.objects.size).toBe(0);
  });

  it("only removes the files it rejected itself, not other marked files", async () => {
    const { userId, weddingId } = await setup();
    const { token } = await tokenOf(userId, null);
    const kept = await savedPhoto(token);
    const other = await FileRecord.findOne({ objectKey: { $regex: keyOf(kept.image.url) } });
    // Some earlier delete left a marked file behind (storage was down then).
    await FileRecord.updateOne({ _id: other!._id }, { deleteFailedAt: new Date() });
    const bad = await uploadPhotos(token, 1, { imageSize: 6 * 1024 * 1024 });
    const res = await confirm(token, { photos: asConfirm(bad) });
    expect((await res.json()).results).toEqual([{ ok: false, code: "FILE_TOO_LARGE" }]);
    // Only the two files of the rejected pair were deleted.
    expect(store.deleteCalls).toBe(2);
    expect(await FileRecord.countDocuments({ weddingId, deleteFailedAt: { $exists: true } })).toBe(
      1,
    );
  });

  it("validates the body: 1 to 50 photos, sane sizes", async () => {
    const { userId } = await setup();
    const { token } = await tokenOf(userId, null);
    const photo = { ticket: "x", width: 10, height: 10 };
    for (const body of [
      {},
      { photos: [] },
      { photos: Array.from({ length: 51 }, () => photo) },
      { photos: [{ ...photo, width: 0 }] },
      { photos: [{ ...photo, height: 10001 }] },
      { photos: [{ ...photo, width: 1.5 }] },
    ]) {
      expect((await confirm(token, body)).status).toBe(400);
    }
  });

  it("limits confirmations per address and per code", async () => {
    const { userId } = await setup();
    const { token } = await tokenOf(userId, null);
    const ip = "192.0.2.77";
    const body = { photos: [{ ticket: "x", width: 1, height: 1 }] };
    for (let i = 0; i < 30; i++) expect((await confirm(token, body, ip)).status).toBe(200);
    const res = await confirm(token, body, ip);
    expect(res.status).toBe(429);
    expect((await errorOf(res)).code).toBe("UPLOADS_BUSY");
    expect(res.headers.get("retry-after")).toBeTruthy();
  });

  it("leaves abandoned pending files to the existing cleanup", async () => {
    const { userId, weddingId } = await setup();
    const { token } = await tokenOf(userId, null);
    await uploadPhotos(token, 2);
    await FileRecord.collection.updateMany(
      {},
      { $set: { createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000) } },
    );
    const out = await cleanupStaleFiles();
    expect(out.removed).toBe(4);
    expect(await FileRecord.countDocuments({ weddingId })).toBe(0);
    expect(store.objects.size).toBe(0);
  });
});

describe("uploader names", () => {
  const clean = (v: string) => uploaderNameField.safeParse(v);

  it("trims, collapses spaces and strips control and direction characters", () => {
    expect(clean("  Kiran   Rao ")).toMatchObject({ success: true, data: "Kiran Rao" });
    expect(clean("Ki\u0000ran\u202e\u2066 Rao\u200f")).toMatchObject({
      success: true,
      data: "Kiran Rao",
    });
    expect(clean("   ")).toMatchObject({ success: true, data: "" });
  });

  it("rejects HTML, web addresses and anything over 60 characters", () => {
    for (const v of ["<b>Kiran</b>", "a < b", "https://x.example", "www.example.in", "kiran.com"]) {
      expect(clean(v).success).toBe(false);
    }
    expect(clean("a".repeat(60)).success).toBe(true);
    expect(clean("a".repeat(61)).success).toBe(false);
    expect(clean("ర".repeat(60)).success).toBe(true);
    expect(clean("ర".repeat(61)).success).toBe(false);
  });

  it("is refused by confirm with a field error, and saved clean when fine", async () => {
    const { userId, weddingId } = await setup();
    const { token } = await tokenOf(userId, null);
    const uploads = await uploadPhotos(token, 1);
    const res = await confirm(token, { photos: asConfirm(uploads), uploaderName: "<img src=x>" });
    expect(res.status).toBe(400);
    expect(Object.keys((await errorOf(res)).fields!)).toEqual(["uploaderName"]);
    await confirm(token, { photos: asConfirm(uploads), uploaderName: "" });
    expect((await Photo.findOne({ weddingId }))!.uploaderName).toBeUndefined();
  });

  it("stores no address or browser details", async () => {
    const { userId, weddingId } = await setup();
    const { token } = await tokenOf(userId, null);
    await savedPhoto(token);
    const photo = (await Photo.findOne({ weddingId }).lean())!;
    expect(Object.keys(photo).sort()).toEqual(
      [
        "__v",
        "_id",
        "createdAt",
        "fileId",
        "height",
        "hidden",
        "publicKey",
        "qrCodeId",
        "thumbFileId",
        "updatedAt",
        "uploaderName",
        "weddingId",
        "width",
      ].sort(),
    );
  });
});

describe("moderation", () => {
  async function withPhotos(n = 3) {
    const a = await setup();
    const eventId = await addEvent(a.userId);
    const { token } = await tokenOf(a.userId, null);
    for (let i = 0; i < n; i++) await savedPhoto(token, { eventId });
    const photos = await Photo.find({ weddingId: a.weddingId }).sort({ createdAt: -1 }).lean();
    return { ...a, eventId, token, photos };
  }
  const list = (userId: string, query = "") => send(photosList, `/api/photos${query}`, { userId });

  it("lists newest first with signed links, and pages by cursor", async () => {
    const { userId, photos } = await withPhotos(3);
    const first = await (await list(userId, "?limit=2")).json();
    expect(first.items.map((i: { id: string }) => i.id)).toEqual(
      photos.slice(0, 2).map((p) => String(p._id)),
    );
    expect(first.items[0]).toMatchObject({
      eventName: "Reception",
      uploaderName: "Kiran",
      hidden: false,
      width: 2000,
      height: 1500,
    });
    expect(first.items[0].thumbUrl).toMatch(/^https:\/\/storage\.test\/get\/.*ttl=600$/);
    expect(first.items[0].fullUrl).toMatch(/ttl=600$/);
    expect(first.nextCursor).toEqual(expect.any(String));
    const second = await (await list(userId, `?limit=2&cursor=${first.nextCursor}`)).json();
    expect(second.items.map((i: { id: string }) => i.id)).toEqual([String(photos[2]!._id)]);
    expect(second.nextCursor).toBeNull();
  });

  it("filters by event, by none and by hidden, and refuses bad queries", async () => {
    const { userId, token, eventId } = await withPhotos(1);
    await savedPhoto(token);
    expect((await (await list(userId, `?eventId=${eventId}`)).json()).items).toHaveLength(1);
    expect((await (await list(userId, "?eventId=none")).json()).items).toHaveLength(1);
    expect((await (await list(userId, "?hidden=true")).json()).items).toHaveLength(0);
    for (const q of ["?limit=0", "?limit=101", "?eventId=zzz", "?hidden=maybe", "?cursor=@@@"]) {
      expect((await list(userId, q)).status).toBe(400);
    }
  });

  it("counts a photo saved with eventId null as having no event", async () => {
    const { userId, photos } = await withPhotos(2);
    await Photo.updateMany({ _id: photos[0]!._id }, { $set: { eventId: null } });
    const none = await (await list(userId, "?eventId=none")).json();
    expect(none.items.map((i: { id: string }) => i.id)).toContain(String(photos[0]!._id));
  });

  it("lets an Admin and a Manager hide, show and delete, and nobody else", async () => {
    const { userId, managerId, photos } = await withPhotos(2);
    const id = String(photos[0]!._id);
    for (const who of [userId, managerId]) {
      for (const hidden of [true, false]) {
        const res = await send(
          photoPatch,
          `/api/photos/${id}`,
          { method: "PATCH", userId: who, body: { hidden } },
          { id },
        );
        expect(res.status).toBe(200);
        expect((await res.json()).photo.hidden).toBe(hidden);
      }
    }
    const del = await send(
      photoDelete,
      `/api/photos/${id}`,
      { method: "DELETE", userId: managerId },
      { id },
    );
    expect(del.status).toBe(204);
    expect(await Photo.findById(id)).toBeNull();

    const other = await setup();
    const id2 = String(photos[1]!._id);
    const bad = [
      await send(
        photoPatch,
        `/api/photos/${id2}`,
        { method: "PATCH", userId: other.userId, body: { hidden: true } },
        { id: id2 },
      ),
      await send(
        photoDelete,
        `/api/photos/${id2}`,
        { method: "DELETE", userId: other.userId },
        { id: id2 },
      ),
    ];
    expect(bad.map((r) => r.status)).toEqual([404, 404]);
    expect((await Photo.findById(id2))!.hidden).toBe(false);
    expect(
      (
        await send(
          photoPatch,
          `/api/photos/${id2}`,
          { method: "PATCH", body: { hidden: true } },
          { id: id2 },
        )
      ).status,
    ).toBe(401);
    expect(
      (await send(photoDelete, `/api/photos/${id2}`, { method: "DELETE" }, { id: id2 })).status,
    ).toBe(401);
    expect((await send(photosList, "/api/photos")).status).toBe(401);
  });

  it("deleting a photo removes it, marks and removes both files, and lowers the counter", async () => {
    const { userId, weddingId, photos } = await withPhotos(2);
    expect(await used(weddingId)).toBe(5000);
    const p = photos[0]!;
    const files = await FileRecord.find({ _id: { $in: [p.fileId, p.thumbFileId] } }).lean();
    const id = String(p._id);
    await send(photoDelete, `/api/photos/${id}`, { method: "DELETE", userId }, { id });
    expect(await FileRecord.countDocuments({ _id: { $in: [p.fileId, p.thumbFileId] } })).toBe(0);
    for (const f of files) expect(store.objects.has(f.objectKey)).toBe(false);
    expect(await used(weddingId)).toBe(2500);
  });

  it("keeps the files marked for the cleanup when storage refuses the delete", async () => {
    const { userId, weddingId, photos } = await withPhotos(1);
    const p = photos[0]!;
    store.failDeletes = true;
    const id = String(p._id);
    expect(
      (await send(photoDelete, `/api/photos/${id}`, { method: "DELETE", userId }, { id })).status,
    ).toBe(204);
    expect(await Photo.countDocuments()).toBe(0);
    const left = await FileRecord.find({ weddingId }).lean();
    expect(left).toHaveLength(2);
    expect(left.every((f) => f.deleteFailedAt)).toBe(true);
    store.failDeletes = false;
    expect((await cleanupStaleFiles()).removed).toBe(2);
    expect(await FileRecord.countDocuments()).toBe(0);
    expect(await used(weddingId)).toBe(0);
  });

  it("cannot be deleted through the files API", async () => {
    const { userId, photos } = await withPhotos(1);
    const id = String(photos[0]!.fileId);
    const res = await send(fileDelete, `/api/files/${id}`, { method: "DELETE", userId }, { id });
    expect(res.status).toBe(409);
  });

  it("does bulk hide, show and delete, up to 200, all or nothing", async () => {
    const { userId, managerId, photos } = await withPhotos(3);
    const ids = photos.map((p) => String(p._id));
    const bulk = (body: unknown, who = userId) =>
      send(bulkRoute, "/api/photos/bulk", { method: "POST", userId: who, body });
    expect(await (await bulk({ action: "hide", ids })).json()).toEqual({ updated: 3 });
    expect(await Photo.countDocuments({ hidden: true })).toBe(3);
    expect(await (await bulk({ action: "show", ids: ids.slice(0, 2) }, managerId)).json()).toEqual({
      updated: 2,
    });
    expect(await Photo.countDocuments({ hidden: true })).toBe(1);

    const foreign = new Types.ObjectId().toHexString();
    const mixed = await bulk({ action: "delete", ids: [...ids, foreign] });
    expect(mixed.status).toBe(404);
    expect(await Photo.countDocuments()).toBe(3);

    expect((await bulk({ action: "hide", ids: [] })).status).toBe(400);
    expect(
      (await bulk({ action: "hide", ids: Array.from({ length: 201 }, () => foreign) })).status,
    ).toBe(400);
    expect((await bulk({ action: "explode", ids })).status).toBe(400);
    expect(
      (await send(bulkRoute, "/api/photos/bulk", { method: "POST", body: { action: "hide", ids } }))
        .status,
    ).toBe(401);

    expect(await (await bulk({ action: "delete", ids })).json()).toEqual({ updated: 3 });
    expect(await Photo.countDocuments()).toBe(0);
    expect(await FileRecord.countDocuments()).toBe(0);
  });

  it("never lets another wedding's Admin reach a photo through a bulk call", async () => {
    const { photos } = await withPhotos(1);
    const other = await setup();
    const res = await send(bulkRoute, "/api/photos/bulk", {
      method: "POST",
      userId: other.userId,
      body: { action: "delete", ids: [String(photos[0]!._id)] },
    });
    expect(res.status).toBe(404);
    expect(await Photo.countDocuments()).toBe(1);
    const mine = await (await list(other.userId)).json();
    expect(mine.items).toHaveLength(0);
  });

  it("lists every photo for the zip, hidden ones marked, 100 to a page", async () => {
    const { userId, photos, eventId } = await withPhotos(3);
    await Photo.updateOne({ _id: photos[0]!._id }, { hidden: true });
    const res = await send(exportRoute, "/api/photos/export-list", { userId });
    const body = await res.json();
    expect(body.items).toHaveLength(3);
    expect(body.items.filter((i: { hidden: boolean }) => i.hidden)).toHaveLength(1);
    expect(body.items[0].url).toMatch(/^https:\/\/storage\.test\/get\//);
    expect(body.items[0].fileName).toMatch(/^reception\/[0-9a-f]{8}-kiran\.jpg$/);
    expect(body.nextCursor).toBeNull();
    const one = await (
      await send(exportRoute, `/api/photos/export-list?eventId=${eventId}`, { userId })
    ).json();
    expect(one.items).toHaveLength(3);

    const docs = Array.from({ length: 105 }, (_, i) => ({
      weddingId: photos[0]!.weddingId,
      qrCodeId: photos[0]!.qrCodeId,
      publicKey: `k${String(i).padStart(23, "0")}`,
      fileId: new Types.ObjectId(),
      thumbFileId: new Types.ObjectId(),
      width: 10,
      height: 10,
    }));
    await Photo.insertMany(docs);
    const page1 = await (await send(exportRoute, "/api/photos/export-list", { userId })).json();
    expect(page1.items).toHaveLength(100);
    const page2 = await (
      await send(exportRoute, `/api/photos/export-list?cursor=${page1.nextCursor}`, { userId })
    ).json();
    expect(page2.items).toHaveLength(8);
    expect(page2.nextCursor).toBeNull();
  });

  it("gives a signed download link with a clean file name, for Admin and Manager", async () => {
    const { userId, managerId, photos } = await withPhotos(1);
    const id = String(photos[0]!._id);
    for (const who of [userId, managerId]) {
      const res = await send(downloadRoute, `/api/photos/${id}/download`, { userId: who }, { id });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.fileName).toBe(`reception-${id.slice(-8)}-kiran.jpg`);
      expect(body.url).toMatch(/ttl=600&name=reception-.*-kiran\.jpg$/);
    }
  });

  it("refuses the download link without a session, and for another wedding's or a missing photo", async () => {
    const { photos } = await withPhotos(1);
    const id = String(photos[0]!._id);
    const path = `/api/photos/${id}/download`;
    expect((await send(downloadRoute, path, {}, { id })).status).toBe(401);
    const other = await setup();
    const res = await send(downloadRoute, path, { userId: other.userId }, { id });
    expect(res.status).toBe(404);
    expect((await errorOf(res)).code).toBe("NOT_FOUND");
    const missing = new Types.ObjectId().toHexString();
    expect(
      (
        await send(
          downloadRoute,
          `/api/photos/${missing}/download`,
          { userId: other.userId },
          { id: missing },
        )
      ).status,
    ).toBe(404);
  });

  it("needs a session and is scoped to the wedding on the export list", async () => {
    await withPhotos(1);
    expect((await send(exportRoute, "/api/photos/export-list")).status).toBe(401);
    const other = await setup();
    const body = await (
      await send(exportRoute, "/api/photos/export-list", { userId: other.userId })
    ).json();
    expect(body.items).toEqual([]);
  });
});

describe("the public gallery", () => {
  async function gallery() {
    const a = await setup();
    const eventId = await addEvent(a.userId);
    const { token } = await tokenOf(a.userId, null);
    await Wedding.updateOne(
      { _id: a.weddingId },
      { slug: "priya-and-ravi", websitePublished: true, galleryEnabled: true },
    );
    for (let i = 0; i < 3; i++) await savedPhoto(token, { eventId });
    const photos = await Photo.find({ weddingId: a.weddingId }).sort({ createdAt: -1 }).lean();
    return { ...a, eventId, token, photos, slug: "priya-and-ravi" };
  }
  const gal = (slug: string, query = "", ip = nextIp()) =>
    send(galleryRoute, `/api/public/w/${slug}/photos${query}`, { ip }, { slug });
  const image = (route: unknown, publicKey: string, ip = nextIp()) =>
    send(route, `/api/public/photos/${publicKey}/thumb`, { ip }, { publicKey });

  it("lists the photos newest first, 24 to a page, with image addresses and nothing private", async () => {
    const g = await gallery();
    const res = await gal(g.slug);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("x-robots-tag")).toMatch(/noindex/);
    const body = await res.json();
    expect(body.items).toHaveLength(3);
    expect(Object.keys(body.items[0]).sort()).toEqual(
      [
        "eventId",
        "eventName",
        "fullUrl",
        "height",
        "publicKey",
        "thumbUrl",
        "uploaderName",
        "width",
      ].sort(),
    );
    expect(body.items[0]).toMatchObject({
      publicKey: g.photos[0]!.publicKey,
      eventName: "Reception",
      thumbUrl: `/api/public/photos/${g.photos[0]!.publicKey}/thumb`,
      fullUrl: `/api/public/photos/${g.photos[0]!.publicKey}/full`,
    });
    const text = JSON.stringify(body);
    expect(text).not.toContain(String(g.weddingId));
    expect(text).not.toMatch(/storage\.test|objectKey|weddings\//);
  });

  it("pages by cursor, filters by event, and caps the page at 48", async () => {
    const g = await gallery();
    const first = await (await gal(g.slug, "?limit=2")).json();
    expect(first.items).toHaveLength(2);
    const second = await (await gal(g.slug, `?limit=2&cursor=${first.nextCursor}`)).json();
    expect(second.items).toHaveLength(1);
    expect(second.nextCursor).toBeNull();
    expect((await (await gal(g.slug, `?eventId=${g.eventId}`)).json()).items).toHaveLength(3);
    expect(
      (await (await gal(g.slug, `?eventId=${new Types.ObjectId()}`)).json()).items,
    ).toHaveLength(0);
    for (const q of ["?limit=49", "?limit=0", "?eventId=x", "?cursor=@@"]) {
      expect((await gal(g.slug, q)).status).toBe(400);
    }
    expect((await gal(g.slug, "?limit=48")).status).toBe(200);
  });

  it("never lists a hidden photo, at once", async () => {
    const g = await gallery();
    await send(
      photoPatch,
      `/api/photos/${g.photos[0]!._id}`,
      { method: "PATCH", userId: g.userId, body: { hidden: true } },
      { id: String(g.photos[0]!._id) },
    );
    const body = await (await gal(g.slug)).json();
    expect(body.items.map((i: { publicKey: string }) => i.publicKey)).not.toContain(
      g.photos[0]!.publicKey,
    );
    expect(body.items).toHaveLength(2);
  });

  it("answers the same 404 for a gallery that is off, an unpublished site and an unknown address", async () => {
    const g = await gallery();
    const unknown = await gal("no-such-wedding");
    const unknownText = await unknown.text();
    await Wedding.updateOne({ _id: g.weddingId }, { galleryEnabled: false });
    const off = await gal(g.slug);
    await Wedding.updateOne(
      { _id: g.weddingId },
      { galleryEnabled: true, websitePublished: false },
    );
    const unpublished = await gal(g.slug);
    for (const res of [unknown, off, unpublished]) expect(res.status).toBe(404);
    expect(await off.text()).toBe(unknownText);
    expect(await unpublished.text()).toBe(unknownText);
    expect(JSON.parse(unknownText).error.code).toBe("WEDDING_NOT_FOUND");
    expect(off.headers.get("cache-control")).toBe("no-store");
  });

  it("redirects an image to a short-lived signed link, privately cached for a minute", async () => {
    const g = await gallery();
    const key = g.photos[0]!.publicKey;
    for (const [route, kind] of [
      [photoImageThumb, "thumb"],
      [photoImageFull, "full"],
    ] as const) {
      const res = await send(
        route,
        `/api/public/photos/${key}/${kind}`,
        { ip: nextIp() },
        { publicKey: key },
      );
      expect(res.status).toBe(302);
      expect(res.headers.get("location")).toMatch(/^https:\/\/storage\.test\/get\/.*\?ttl=60$/);
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(res.headers.get("x-robots-tag")).toMatch(/noindex/);
    }
    const files = await FileRecord.find({
      _id: { $in: [g.photos[0]!.fileId, g.photos[0]!.thumbFileId] },
    }).lean();
    const thumb = files.find((f) => f.purpose === "photo-thumb")!;
    const res = await send(photoImageThumb, "", { ip: nextIp() }, { publicKey: key });
    expect(res.headers.get("location")).toContain(thumb.objectKey);
  });

  it("answers every image failure with the same 404", async () => {
    const g = await gallery();
    const key = g.photos[0]!.publicKey;
    const fetchKey = async (k: string) => {
      const res = await image(photoImageFull, k);
      return [res.status, await res.text(), res.headers.get("cache-control")] as const;
    };
    const unknown = await fetchKey("A".repeat(24));
    const malformed = await fetchKey("short");
    expect(unknown[0]).toBe(404);
    expect(unknown[2]).toBe("no-store");
    expect(malformed).toEqual(unknown);

    await Photo.updateOne({ publicKey: key }, { hidden: true });
    expect(await fetchKey(key)).toEqual(unknown);
    await Photo.updateOne({ publicKey: key }, { hidden: false });
    expect((await fetchKey(key))[0]).toBe(302);

    await Wedding.updateOne({ _id: g.weddingId }, { galleryEnabled: false });
    expect(await fetchKey(key)).toEqual(unknown);
    await Wedding.updateOne(
      { _id: g.weddingId },
      { galleryEnabled: true, websitePublished: false },
    );
    expect(await fetchKey(key)).toEqual(unknown);
    await Wedding.updateOne({ _id: g.weddingId }, { websitePublished: true });

    // A deleted photo, and one whose file is marked for deletion.
    await FileRecord.updateOne({ _id: g.photos[0]!.fileId }, { deleteFailedAt: new Date() });
    expect(await fetchKey(key)).toEqual(unknown);
    const key2 = g.photos[1]!.publicKey;
    await Photo.deleteOne({ publicKey: key2 });
    expect(await fetchKey(key2)).toEqual(unknown);
  });

  it("limits image requests per address at 600 a minute, far above the page data's 120", async () => {
    const g = await gallery();
    const key = g.photos[0]!.publicKey;
    const ip = "198.51.100.200";
    await RateLimit.insertMany(
      Array.from({ length: 599 }, () => ({
        key: `photo-image:ip:${ip}`,
        expiresAt: new Date(Date.now() + 60_000),
      })),
    );
    expect((await image(photoImageThumb, key, ip)).status).toBe(302);
    expect((await image(photoImageThumb, key, ip)).status).toBe(429);
  });

  it("leaves the public website's answer exactly as it was", async () => {
    const g = await gallery();
    const res = await send(
      publicSiteRoute,
      `/api/public/w/${g.slug}`,
      { ip: nextIp() },
      { slug: g.slug },
    );
    const body = await res.json();
    expect(Object.keys(body.wedding).sort()).toEqual(
      [
        "blessingLine",
        "brideName",
        "coverFit",
        "coverFocusX",
        "coverFocusY",
        "coverUrl",
        "coverZoom",
        "galleryEnabled",
        "groomName",
        "hostsLine",
        "secondaryLanguage",
        "secondaryNames",
        "showCountdown",
        "symbol",
        "theme",
        "weddingDate",
      ].sort(),
    );
    expect(body.wedding.galleryEnabled).toBe(true);
    expect(JSON.stringify(body)).not.toContain(g.photos[0]!.publicKey);
    expect(Object.keys(body).sort()).toEqual(["events", "wedding"]);
  });

  it("is turned on and off through the website settings by an Admin and a Manager", async () => {
    const a = await setup();
    for (const who of [a.userId, a.managerId]) {
      for (const galleryEnabled of [true, false]) {
        const res = await send(websitePatch, "/api/wedding/website", {
          method: "PATCH",
          userId: who,
          body: { galleryEnabled },
        });
        expect(res.status).toBe(200);
        expect((await res.json()).website.galleryEnabled).toBe(galleryEnabled);
      }
    }
  });
});

describe("deleting events and weddings", () => {
  it("counts an event's photos in the delete impact, deletes them and marks and removes their files", async () => {
    const { userId, weddingId } = await setup();
    const eventId = await addEvent(userId);
    const keep = await addEvent(userId, "Sangeet", "2027-02-13");
    const { token } = await tokenOf(userId, null);
    await savedPhoto(token, { eventId });
    await savedPhoto(token, { eventId });
    await savedPhoto(token, { eventId: keep });
    expect(await used(weddingId)).toBe(7500);

    const impact = await send(
      impactRoute,
      `/api/events/${eventId}/delete-impact`,
      { userId },
      { id: eventId },
    );
    expect(await impact.json()).toMatchObject({ photos: 2, qrCodes: 1 });

    const res = await send(
      deleteEventRoute,
      `/api/events/${eventId}`,
      { method: "DELETE", userId },
      { id: eventId },
    );
    expect(res.status).toBe(204);
    expect(await Photo.countDocuments({ weddingId })).toBe(1);
    expect(await Photo.countDocuments({ weddingId, eventId })).toBe(0);
    expect(await FileRecord.countDocuments({ weddingId })).toBe(2);
    expect(store.objects.size).toBe(2);
    expect(await used(weddingId)).toBe(2500);
  });

  it("leaves the files marked for the cleanup when storage is down during an event delete", async () => {
    const { userId, weddingId } = await setup();
    const eventId = await addEvent(userId);
    const { token } = await tokenOf(userId, null);
    await savedPhoto(token, { eventId });
    store.failDeletes = true;
    await send(
      deleteEventRoute,
      `/api/events/${eventId}`,
      { method: "DELETE", userId },
      { id: eventId },
    );
    expect(await Photo.countDocuments()).toBe(0);
    const files = await FileRecord.find({ weddingId }).lean();
    expect(files).toHaveLength(2);
    expect(files.every((f) => f.deleteFailedAt)).toBe(true);
    store.failDeletes = false;
    expect((await cleanupStaleFiles()).removed).toBe(2);
    expect(await used(weddingId)).toBe(0);
  });

  it("deletes the photos, codes and files of a wedding with the wedding, and only that wedding's", async () => {
    const a = await setup();
    const b = await setup();
    await savedPhoto((await tokenOf(a.userId, null)).token);
    await savedPhoto((await tokenOf(b.userId, null)).token);
    const slug = (await Wedding.findById(a.weddingId))!.slug;
    const res = await send(deleteWeddingRoute, "/api/wedding", {
      method: "DELETE",
      userId: a.userId,
      body: { confirmSlug: slug },
    });
    expect(res.status).toBe(204);
    expect(await Photo.countDocuments({ weddingId: a.weddingId })).toBe(0);
    expect(await QrCode.countDocuments({ weddingId: a.weddingId })).toBe(0);
    expect(await FileRecord.countDocuments({ weddingId: a.weddingId })).toBe(0);
    expect(await Photo.countDocuments({ weddingId: b.weddingId })).toBe(1);
    expect(await FileRecord.countDocuments({ weddingId: b.weddingId })).toBe(2);
  });
});

describe("isolation", () => {
  it("never reaches another wedding's code, photo or files with a token of one's own", async () => {
    const a = await setup();
    const b = await setup();
    const tokenA = (await tokenOf(a.userId, null)).token;
    const tokenB = (await tokenOf(b.userId, null)).token;
    await savedPhoto(tokenB);
    const uploadsA = await uploadPhotos(tokenA, 1);
    // A's ticket on B's code, and B's data through A's admin routes.
    expect(
      (await (await confirm(tokenB, { photos: asConfirm(uploadsA) })).json()).results[0].ok,
    ).toBe(false);
    expect(
      (await (await send(photosList, "/api/photos", { userId: a.userId })).json()).items,
    ).toEqual([]);
    const listB = await (await send(qrList, "/api/qr-codes", { userId: a.userId })).json();
    expect(listB.items).toHaveLength(1);
    expect(listB.items[0].photoCount).toBe(0);
    expect(listB.storage.photoCount).toBe(0);
  });
});
