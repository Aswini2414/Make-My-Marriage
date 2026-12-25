import mongoose, { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE as deleteEventRoute } from "@/app/api/events/[id]/route";
import { POST as createEventRoute } from "@/app/api/events/route";
import { POST as confirmRoute } from "@/app/api/files/[id]/confirm/route";
import { POST as uploadUrlRoute } from "@/app/api/files/upload-url/route";
import { GET as publicCoverRoute } from "@/app/api/public/w/[slug]/cover/route";
import { GET as publicSiteRoute } from "@/app/api/public/w/[slug]/route";
import { GET as slugAvailable } from "@/app/api/wedding/slug-available/route";
import { DELETE as deleteWeddingRoute } from "@/app/api/wedding/route";
import {
  DELETE as coverDelete,
  PATCH as coverPatch,
  PUT as coverPut,
} from "@/app/api/wedding/website/cover/route";
import { PUT as liveLinkPut } from "@/app/api/wedding/website/live-links/[eventId]/route";
import { POST as publishRoute } from "@/app/api/wedding/website/publish/route";
import { GET as websiteGet, PATCH as websitePatch } from "@/app/api/wedding/website/route";
import { PUT as slugPut } from "@/app/api/wedding/website/slug/route";
import { POST as unpublishRoute } from "@/app/api/wedding/website/unpublish/route";
import robots from "@/app/robots";
import { RateLimit } from "@/lib/rate-limit";
import { NOINDEX, noindexHeaders, noindexMetadata, ROBOTS_DISALLOW } from "@/lib/robots";
import { Event } from "@/modules/events/model";
import { FileRecord } from "@/modules/files/model";
import { Guest } from "@/modules/guests/model";
import { Task } from "@/modules/tasks/model";
import { Vendor } from "@/modules/vendors/model";
import { Wedding } from "@/modules/weddings/model";
import { THEMES, toTheme } from "@/modules/weddings/schema";
import { isLiveNow } from "@/modules/website/live";
import nextConfig from "../../next.config";
import { createMember, createUser, emptyDb, request, resetDb } from "../helpers";

// The storage layer is replaced by an in-memory fake: no network, no real bucket.
const store = vi.hoisted(() => ({
  objects: new Map<string, { size: number; contentType: string }>(),
  failDeletes: false,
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
    getObjectBytes: async (key: string) =>
      store.objects.has(key) ? new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]) : null,
    deleteObject: async (key: string) => {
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

async function member(role: "admin" | "manager" = "admin", weddingId?: Types.ObjectId) {
  const m = await createMember(role, undefined, weddingId);
  return { userId: String(m.user._id), weddingId: m.weddingId as Types.ObjectId };
}
const slugOf = async (weddingId: unknown) => (await Wedding.findById(weddingId))!.slug;

const site = (userId: string) => send(websiteGet, "/api/wedding/website", { userId });
const patchSite = (userId: string, body: unknown) =>
  send(websitePatch, "/api/wedding/website", { method: "PATCH", userId, body });
const putSlug = (userId: string, slug: unknown) =>
  send(slugPut, "/api/wedding/website/slug", { method: "PUT", userId, body: { slug } });
const publish = (userId: string) =>
  send(publishRoute, "/api/wedding/website/publish", { method: "POST", userId, body: {} });
const unpublish = (userId: string) =>
  send(unpublishRoute, "/api/wedding/website/unpublish", { method: "POST", userId, body: {} });
const putCover = (userId: string, fileId: unknown) =>
  send(coverPut, "/api/wedding/website/cover", { method: "PUT", userId, body: { fileId } });
const patchCover = (userId: string, body: unknown) =>
  send(coverPatch, "/api/wedding/website/cover", { method: "PATCH", userId, body });
const framed = (fileId: string, over: Record<string, unknown> = {}) => ({
  fileId,
  coverFocusX: 40,
  coverFocusY: 20,
  coverZoom: 1.5,
  coverFit: "fill",
  ...over,
});
const delCover = (userId: string) =>
  send(coverDelete, "/api/wedding/website/cover", { method: "DELETE", userId });
const putLive = (userId: string, eventId: string, url: unknown) =>
  send(
    liveLinkPut,
    `/api/wedding/website/live-links/${eventId}`,
    { method: "PUT", userId, body: { url } },
    { eventId },
  );
const pub = (slug: string, ip = "10.0.0.1") =>
  send(publicSiteRoute, `/api/public/w/${slug}`, { ip }, { slug });
const pubCover = (slug: string, ip = "10.0.0.1") =>
  send(publicCoverRoute, `/api/public/w/${slug}/cover`, { ip }, { slug });

const ID = "jfKfPfyJRdk";
const WATCH = `https://www.youtube.com/watch?v=${ID}`;
const EMBED = `https://www.youtube-nocookie.com/embed/${ID}`;

const addEvent = (weddingId: Types.ObjectId, over: Record<string, unknown> = {}) =>
  Event.create({
    weddingId,
    name: "Muhurtham",
    type: "Muhurtham",
    date: "2027-02-14",
    time: "09:30",
    venueName: "Rose Hall",
    address: "12 Park Road",
    dressCode: "Traditional",
    mapLink: "https://maps.example.com/rose",
    notes: "PRIVATE NOTE: use the side gate",
    ...over,
  });

/** A confirmed cover photo, as the uploads flow leaves it. */
async function coverFile(userId: string) {
  const res = await send(uploadUrlRoute, "/api/files/upload-url", {
    method: "POST",
    userId,
    body: { purpose: "cover", contentType: "image/jpeg", sizeBytes: 5000, fileName: "us.jpg" },
  });
  expect(res.status).toBe(201);
  const { fileId } = await res.json();
  const file = (await FileRecord.findById(fileId))!;
  store.objects.set(file.objectKey, { size: 5000, contentType: "image/jpeg" });
  const ok = await send(
    confirmRoute,
    `/api/files/${fileId}/confirm`,
    { method: "POST", userId, body: {} },
    { id: fileId },
  );
  expect(ok.status).toBe(200);
  return { fileId: fileId as string, key: file.objectKey };
}

/** A published wedding with an admin, a manager and one event with a live link. */
async function published() {
  const admin = await member("admin");
  const manager = await member("manager", admin.weddingId);
  await Wedding.updateOne(
    { _id: admin.weddingId },
    { slug: "priya-and-ravi", websitePublished: true },
  );
  await addEvent(admin.weddingId, { youtubeLink: WATCH });
  return { ...admin, managerId: manager.userId, slug: "priya-and-ravi" };
}

describe("theme", () => {
  it("has the nine themes and reads unknown stored values as kalyanam", () => {
    expect([...THEMES]).toEqual([
      "kalyanam",
      "jasmine",
      "studio",
      "blush",
      "gopuram",
      "mayuri",
      "pushpa",
      "grace",
      "linen",
    ]);
    expect(toTheme("classic")).toBe("kalyanam");
    expect(toTheme(undefined)).toBe("kalyanam");
    expect(toTheme("blush")).toBe("blush");
  });
});

describe("GET and PATCH /api/wedding/website", () => {
  it("returns the settings, the share link and the live links to a member", async () => {
    const { userId, weddingId } = await member("manager");
    const ev = await addEvent(weddingId, { youtubeLink: WATCH });
    const res = await site(userId);
    expect(res.status).toBe(200);
    const data = (await res.json()).website;
    expect(data).toMatchObject({
      theme: "kalyanam",
      themes: [...THEMES],
      published: false,
      galleryEnabled: false,
      coverFileId: null,
    });
    expect(data.path).toBe(`/w/${data.slug}`);
    expect(data.url.endsWith(data.path)).toBe(true);
    expect(data.liveLinks).toEqual([
      expect.objectContaining({ eventId: String(ev._id), youtubeLink: WATCH, embedUrl: EMBED }),
    ]);
  });

  it("lets an Admin and a Manager change the theme and the gallery toggle", async () => {
    const a = await member("admin");
    const m = await member("manager", a.weddingId);
    expect((await patchSite(a.userId, { theme: "jasmine" })).status).toBe(200);
    const res = await patchSite(m.userId, { theme: "blush", galleryEnabled: true });
    expect(res.status).toBe(200);
    const w = (await Wedding.findById(a.weddingId))!;
    expect(w.theme).toBe("blush");
    expect(w.galleryEnabled).toBe(true);
  });

  it("refuses unknown themes, unknown fields and fields that belong to other routes", async () => {
    const { userId, weddingId } = await member("admin");
    for (const body of [
      { theme: "classic" },
      { theme: "" },
      { slug: "sneaky-address" },
      { websitePublished: true },
      { coverFileId: String(new Types.ObjectId()) },
      { weddingId: String(new Types.ObjectId()) },
    ]) {
      const res = await patchSite(userId, body);
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
    const w = (await Wedding.findById(weddingId))!;
    expect(w.websitePublished).toBe(false);
    expect(w.slug).not.toBe("sneaky-address");
  });

  it("requires a login and a workspace", async () => {
    expect((await send(websiteGet, "/api/wedding/website")).status).toBe(401);
    const noBody = await send(websitePatch, "/api/wedding/website", { method: "PATCH", body: {} });
    expect(noBody.status).toBe(401);
    const loner = await createUser("Solo", "solo@example.com");
    expect((await site(String(loner._id))).status).toBe(403);
    expect((await patchSite(String(loner._id), { theme: "blush" })).status).toBe(403);
  });

  it("refuses a write from another origin", async () => {
    const { userId } = await member("admin");
    const res = await send(websitePatch, "/api/wedding/website", {
      method: "PATCH",
      userId,
      origin: "https://evil.example",
      body: { theme: "blush" },
    });
    expect(res.status).toBe(403);
  });
});

describe("wording, language and symbol (PATCH /api/wedding/website)", () => {
  const read = async (userId: string) => (await (await site(userId)).json()).website;

  it("starts with nothing set: empty texts, no language, no symbol, countdown on", async () => {
    const { userId } = await member("admin");
    expect(await read(userId)).toMatchObject({
      blessingLine: "",
      hostsLine: "",
      secondaryLanguage: null,
      secondaryNames: "",
      symbol: null,
      showCountdown: true,
    });
  });

  it("saves the six fields for an Admin and a Manager, cleaned", async () => {
    const a = await member("admin");
    const m = await member("manager", a.weddingId);
    const res = await patchSite(m.userId, {
      blessingLine: "  With the   blessings of our elders ",
      hostsLine: "Together with their families",
      secondaryLanguage: "te",
      secondaryNames: "రాధ & కృష్ణ\u202E",
      symbol: "lotus",
      showCountdown: false,
    });
    expect(res.status).toBe(200);
    expect(await read(a.userId)).toMatchObject({
      blessingLine: "With the blessings of our elders",
      hostsLine: "Together with their families",
      secondaryLanguage: "te",
      secondaryNames: "రాధ & కృష్ణ",
      symbol: "lotus",
      showCountdown: false,
    });
    expect((await patchSite(a.userId, { symbol: "ganesha" })).status).toBe(200);
  });

  it("removes a field when it is sent empty or null, and the names go with the language", async () => {
    const { userId, weddingId } = await member("admin");
    await patchSite(userId, {
      blessingLine: "Blessed",
      secondaryLanguage: "ta",
      secondaryNames: "ராதா & கிருஷ்ணா",
      symbol: "om",
    });
    await patchSite(userId, { blessingLine: "  ", symbol: null });
    const stored = (await Wedding.findById(weddingId).lean())!;
    expect(stored.blessingLine).toBeUndefined();
    expect(stored.symbol).toBeUndefined();
    await patchSite(userId, { secondaryLanguage: null });
    const cleared = (await Wedding.findById(weddingId).lean())!;
    expect(cleared.secondaryLanguage).toBeUndefined();
    expect(cleared.secondaryNames).toBeUndefined();
  });

  it("drops the names when the language changes without new names", async () => {
    const { userId, weddingId } = await member("admin");
    await patchSite(userId, { secondaryLanguage: "te", secondaryNames: "రాధ" });
    // The same language again keeps them.
    await patchSite(userId, { secondaryLanguage: "te" });
    expect((await Wedding.findById(weddingId).lean())!.secondaryNames).toBe("రాధ");
    // A different one removes them; new names with it are kept.
    await patchSite(userId, { secondaryLanguage: "ta" });
    const changed = (await Wedding.findById(weddingId).lean())!;
    expect(changed.secondaryLanguage).toBe("ta");
    expect(changed.secondaryNames).toBeUndefined();
    await patchSite(userId, { secondaryLanguage: "ta", secondaryNames: "ராதா" });
    await patchSite(userId, { secondaryLanguage: "kn", secondaryNames: "ರಾಧಾ" });
    expect((await Wedding.findById(weddingId).lean())!.secondaryNames).toBe("ರಾಧಾ");
  });

  it("does not save names without a language", async () => {
    const { userId, weddingId } = await member("admin");
    const res = await patchSite(userId, { secondaryNames: "రాధ" });
    expect(res.status).toBe(400);
    expect((await res.json()).error.fields.secondaryNames).toBe("Choose a language first.");
    // Nor when the same request removes the language.
    await patchSite(userId, { secondaryLanguage: "te", secondaryNames: "రాధ" });
    const both = await patchSite(userId, { secondaryLanguage: null, secondaryNames: "రాధ" });
    expect(both.status).toBe(400);
    expect((await Wedding.findById(weddingId).lean())!.secondaryNames).toBe("రాధ");
    // With a language already saved, names alone are fine.
    expect((await patchSite(userId, { secondaryNames: "కృష్ణ" })).status).toBe(200);
  });

  it("rejects HTML, web addresses, long texts and unknown choices with a message per field", async () => {
    const { userId } = await member("admin");
    for (const [body, field] of [
      [{ blessingLine: "<b>x</b>" }, "blessingLine"],
      [{ hostsLine: "see www.example.com" }, "hostsLine"],
      [{ blessingLine: "a".repeat(81) }, "blessingLine"],
      [{ hostsLine: "a".repeat(81) }, "hostsLine"],
      [{ secondaryLanguage: "te", secondaryNames: "ర".repeat(61) }, "secondaryNames"],
      [{ secondaryLanguage: "xx" }, "secondaryLanguage"],
      [{ symbol: "star" }, "symbol"],
    ] as const) {
      const res = await patchSite(userId, body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(Object.keys((await res.json()).error.fields)).toContain(field);
    }
  });

  it("puts the wording in the public and preview answers (public by design)", async () => {
    const p = await published();
    await patchSite(p.userId, {
      blessingLine: "With love",
      secondaryLanguage: "ur",
      secondaryNames: "رادھا & کرشن",
      symbol: "none",
      showCountdown: false,
    });
    const body = await (await pub(p.slug)).json();
    expect(body.wedding).toMatchObject({
      blessingLine: "With love",
      hostsLine: "",
      secondaryLanguage: "ur",
      secondaryNames: "رادھا & کرشن",
      symbol: "none",
      showCountdown: false,
    });
  });

  it("reads an unknown stored language as none", async () => {
    const p = await published();
    await Wedding.collection.updateOne(
      { _id: p.weddingId },
      { $set: { secondaryLanguage: "zz", secondaryNames: "x" } },
    );
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const body = await (await pub(p.slug)).json();
    warn.mockRestore();
    expect(body.wedding.secondaryLanguage).toBeNull();
  });
});

describe("website address", () => {
  it("is changed by an Admin, at once, and the old one is free for someone else", async () => {
    const a = await member("admin");
    const old = await slugOf(a.weddingId);
    const res = await putSlug(a.userId, "our-big-day");
    expect(res.status).toBe(200);
    expect((await res.json()).website.slug).toBe("our-big-day");
    await Wedding.updateOne({ _id: a.weddingId }, { websitePublished: true });
    expect((await pub("our-big-day")).status).toBe(200);
    // The old address no longer leads anywhere (no redirect) ...
    const gone = await pub(old);
    expect(gone.status).toBe(404);
    expect(gone.headers.get("location")).toBeNull();
    // ... and another wedding can take it straight away.
    const b = await member("admin");
    expect((await putSlug(b.userId, old)).status).toBe(200);
  });

  it("is refused to a Manager", async () => {
    const a = await member("admin");
    const m = await member("manager", a.weddingId);
    const before = await slugOf(a.weddingId);
    expect((await putSlug(m.userId, "manager-wants-it")).status).toBe(403);
    expect(await slugOf(a.weddingId)).toBe(before);
  });

  it("refuses reserved words, bad shapes and an address another wedding holds", async () => {
    const a = await member("admin");
    const b = await member("admin");
    for (const word of ["api", "app", "admin", "dashboard", "login", "i", "u", "w", "dev", "www"]) {
      const res = await putSlug(a.userId, word);
      expect(res.status, word).toBe(400);
    }
    for (const bad of [
      "ab",
      "x".repeat(61),
      "has space",
      "-lead",
      "trail-",
      "emoji-💍",
      "",
      5,
      null,
    ]) {
      expect((await putSlug(a.userId, bad)).status, String(bad)).toBe(400);
    }
    const taken = await slugOf(b.weddingId);
    const res = await putSlug(a.userId, taken);
    expect(res.status).toBe(409);
    expect((await errorOf(res)).code).toBe("SLUG_TAKEN");
    expect(await slugOf(a.weddingId)).not.toBe(taken);
  });

  it("refuses a reserved word with its own code", async () => {
    const a = await member("admin");
    expect((await errorOf(await putSlug(a.userId, "admin"))).code).toBe("SLUG_RESERVED");
  });

  it("keeps the same address as a no-op success", async () => {
    const a = await member("admin");
    expect((await putSlug(a.userId, await slugOf(a.weddingId))).status).toBe(200);
  });

  it("requires a login", async () => {
    const res = await send(slugPut, "/api/wedding/website/slug", {
      method: "PUT",
      body: { slug: "abc-def" },
    });
    expect(res.status).toBe(401);
  });
});

describe("GET /api/wedding/slug-available", () => {
  const check = (userId: string, slug: string) =>
    send(slugAvailable, `/api/wedding/slug-available?slug=${encodeURIComponent(slug)}`, {
      userId,
    });

  it("never says whose address is taken, only that it is", async () => {
    const a = await member("admin");
    const b = await member("admin");
    const res = await check(a.userId, await slugOf(b.weddingId));
    const text = JSON.stringify(await res.json());
    expect(text).not.toContain(String(b.weddingId));
    expect(text).not.toContain("Priya");
    expect(text).not.toContain("Ravi");
  });

  it("is limited to 60 checks in 10 minutes per member", async () => {
    const a = await member("admin");
    for (let i = 0; i < 60; i++) {
      expect((await check(a.userId, `free-address-${i}`)).status).toBe(200);
    }
    const res = await check(a.userId, "one-too-many");
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBeTruthy();
    // Another member has their own allowance.
    const b = await member("admin");
    expect((await check(b.userId, "free-address-x")).status).toBe(200);
    expect(await RateLimit.countDocuments({ key: `slug-check:${a.userId}` })).toBe(60);
  });
});

describe("publish and unpublish", () => {
  it("are Admin only, and take effect on the public answer at once", async () => {
    const a = await member("admin");
    const m = await member("manager", a.weddingId);
    await putSlug(a.userId, "our-big-day");
    expect((await publish(m.userId)).status).toBe(403);
    expect((await unpublish(m.userId)).status).toBe(403);
    expect((await pub("our-big-day")).status).toBe(404);
    const res = await publish(a.userId);
    expect(res.status).toBe(200);
    expect((await res.json()).website.published).toBe(true);
    expect((await pub("our-big-day")).status).toBe(200);
    expect((await unpublish(a.userId)).status).toBe(200);
    expect((await pub("our-big-day")).status).toBe(404);
  });

  it("need a login", async () => {
    const p = await send(publishRoute, "/api/wedding/website/publish", {
      method: "POST",
      body: {},
    });
    const u = await send(unpublishRoute, "/api/wedding/website/unpublish", {
      method: "POST",
      body: {},
    });
    expect([p.status, u.status]).toEqual([401, 401]);
  });
});

describe("PUT /api/wedding/website/live-links/:eventId", () => {
  it("stores the normalised link for an Admin or a Manager and returns the embed link", async () => {
    const a = await member("admin");
    const m = await member("manager", a.weddingId);
    const ev = await addEvent(a.weddingId);
    const res = await putLive(m.userId, String(ev._id), `https://youtu.be/${ID}?t=30`);
    expect(res.status).toBe(200);
    expect((await res.json()).liveLink).toMatchObject({ youtubeLink: WATCH, embedUrl: EMBED });
    expect((await Event.findById(ev._id))!.youtubeLink).toBe(WATCH);
    const live = await putLive(a.userId, String(ev._id), `https://www.youtube.com/live/${ID}`);
    expect(live.status).toBe(200);
  });

  it("clears the link with null or an empty string", async () => {
    const a = await member("admin");
    const ev = await addEvent(a.weddingId, { youtubeLink: WATCH });
    for (const empty of [null, ""]) {
      await Event.updateOne({ _id: ev._id }, { youtubeLink: WATCH });
      const res = await putLive(a.userId, String(ev._id), empty);
      expect(res.status).toBe(200);
      expect((await res.json()).liveLink).toMatchObject({ youtubeLink: null, embedUrl: null });
      expect((await Event.findById(ev._id).lean())!.youtubeLink).toBeUndefined();
    }
  });

  it("refuses links that are not one YouTube video, with the reason", async () => {
    const a = await member("admin");
    const ev = await addEvent(a.weddingId);
    for (const url of [
      `http://youtu.be/${ID}`,
      `https://vimeo.com/${ID}`,
      `https://www.youtube.com/embed/${ID}`,
      `https://www.youtube.com/shorts/${ID}`,
      "https://www.youtube.com/playlist?list=PLabcdefghijk",
      "https://www.youtube.com/@couple",
      "https://youtu.be/short",
      "javascript:alert(1)",
      123,
    ]) {
      const res = await putLive(a.userId, String(ev._id), url);
      expect(res.status, String(url)).toBe(400);
      const message = (await errorOf(res)).fields?.url;
      expect(message, String(url)).toBeTruthy();
      expect(message, String(url)).not.toBe("Invalid input");
    }
    const playlist = await putLive(
      a.userId,
      String(ev._id),
      "https://www.youtube.com/playlist?list=PLabcdefghijk",
    );
    expect((await errorOf(playlist)).fields?.url).toMatch(/Playlist/);
    expect((await Event.findById(ev._id).lean())!.youtubeLink).toBeUndefined();
  });

  it("answers 404 for another wedding's event, an unknown event and a malformed id", async () => {
    const a = await member("admin");
    const b = await member("admin");
    const theirs = await addEvent(b.weddingId);
    for (const id of [String(theirs._id), String(new Types.ObjectId()), "not-an-id"]) {
      expect((await putLive(a.userId, id, WATCH)).status, id).toBe(404);
    }
    expect((await Event.findById(theirs._id).lean())!.youtubeLink).toBeUndefined();
  });

  it("needs a login", async () => {
    const a = await member("admin");
    const ev = await addEvent(a.weddingId);
    const res = await send(
      liveLinkPut,
      "/api/wedding/website/live-links/x",
      { method: "PUT", body: { url: WATCH } },
      { eventId: String(ev._id) },
    );
    expect(res.status).toBe(401);
  });

  it("is also kept normalised when set through the events API", async () => {
    const a = await member("admin");
    const res = await send(createEventRoute, "/api/events", {
      method: "POST",
      userId: a.userId,
      body: {
        name: "Sangeet",
        type: "Sangeet",
        date: "2027-02-13",
        time: "19:00",
        venueName: "Hall",
        youtubeLink: `https://youtu.be/${ID}?si=track`,
      },
    });
    expect(res.status).toBe(201);
    expect((await res.json()).event.youtubeLink).toBe(WATCH);
  });
});

describe("cover photo", () => {
  it("is set from a confirmed cover upload by an Admin or Manager", async () => {
    const a = await member("admin");
    const m = await member("manager", a.weddingId);
    const f = await coverFile(m.userId);
    const res = await putCover(m.userId, f.fileId);
    expect(res.status).toBe(200);
    expect((await res.json()).website.coverFileId).toBe(f.fileId);
    expect(String((await Wedding.findById(a.weddingId))!.coverFileId)).toBe(f.fileId);
    expect((await FileRecord.findById(f.fileId))!.attachedAt).toBeTruthy();
    // The same photo again changes nothing and does not fail.
    expect((await putCover(a.userId, f.fileId)).status).toBe(200);
    expect(store.objects.has(f.key)).toBe(true);
  });

  it("deletes the old file when replaced or removed", async () => {
    const a = await member("admin");
    const one = await coverFile(a.userId);
    const two = await coverFile(a.userId);
    await putCover(a.userId, one.fileId);
    expect((await putCover(a.userId, two.fileId)).status).toBe(200);
    expect(await FileRecord.countDocuments({ _id: one.fileId })).toBe(0);
    expect(store.objects.has(one.key)).toBe(false);
    expect(store.objects.has(two.key)).toBe(true);
    const gone = await delCover(a.userId);
    expect(gone.status).toBe(200);
    expect((await gone.json()).website.coverFileId).toBeNull();
    expect(await FileRecord.countDocuments({ weddingId: a.weddingId })).toBe(0);
    expect(store.objects.has(two.key)).toBe(false);
    expect((await Wedding.findById(a.weddingId).lean())!.coverFileId).toBeUndefined();
    // Removing again is fine.
    expect((await delCover(a.userId)).status).toBe(200);
  });

  it("starts every wedding with the default framing, also when none was ever stored", async () => {
    const a = await member("admin");
    expect((await site(a.userId).then((r) => r.json())).website).toMatchObject({
      coverFocusX: 50,
      coverFocusY: 35,
      coverZoom: 1,
    });
    // An older wedding has none of the three fields stored.
    expect((await Wedding.findById(a.weddingId).lean())!.coverZoom).toBeUndefined();
  });

  it("saves how the photo is framed, for an Admin and a Manager, without touching the photo", async () => {
    const a = await member("admin");
    const m = await member("manager", a.weddingId);
    const f = await coverFile(a.userId);
    await putCover(a.userId, f.fileId);
    const res = await patchCover(m.userId, framed(f.fileId, { coverFocusX: 12.3456 }));
    expect(res.status).toBe(200);
    expect((await res.json()).website).toMatchObject({
      coverFileId: f.fileId,
      coverFocusX: 12.35,
      coverFocusY: 20,
      coverZoom: 1.5,
    });
    const w = (await Wedding.findById(a.weddingId).lean())!;
    expect([w.coverFocusX, w.coverFocusY, w.coverZoom]).toEqual([12.35, 20, 1.5]);
    expect(store.objects.has(f.key)).toBe(true);
    expect(String(w.coverFileId)).toBe(f.fileId);
  });

  it("checks the ranges and that all four fields are sent", async () => {
    const a = await member("admin");
    const f = await coverFile(a.userId);
    await putCover(a.userId, f.fileId);
    for (const over of [
      { coverFocusX: -0.01 },
      { coverFocusX: 100.01 },
      { coverFocusY: -1 },
      { coverFocusY: 101 },
      { coverZoom: 0.99 },
      { coverZoom: 3.01 },
      { coverZoom: "2" },
      { coverFocusX: null },
      { coverFocusY: Number.NaN },
    ]) {
      const res = await patchCover(a.userId, framed(f.fileId, over));
      expect(res.status, JSON.stringify(over)).toBe(400);
      expect(Object.keys((await res.json()).error.fields)).toEqual([Object.keys(over)[0]]);
    }
    for (const missing of ["coverFocusX", "coverFocusY", "coverZoom", "fileId"]) {
      const body: Record<string, unknown> = framed(f.fileId);
      delete body[missing];
      expect((await patchCover(a.userId, body)).status, missing).toBe(400);
    }
    // The edges themselves are fine.
    for (const [x, y, z] of [
      [0, 0, 1],
      [100, 100, 3],
    ]) {
      const ok = framed(f.fileId, { coverFocusX: x, coverFocusY: y, coverZoom: z });
      expect((await patchCover(a.userId, ok)).status).toBe(200);
    }
  });

  it("reads an older wedding as fill, and saves fit with the fill settings kept", async () => {
    const a = await member("admin");
    expect((await site(a.userId).then((r) => r.json())).website.coverFit).toBe("fill");
    // An older wedding has no coverFit stored at all.
    expect((await Wedding.findById(a.weddingId).lean())!.coverFit).toBeUndefined();
    const f = await coverFile(a.userId);
    await putCover(a.userId, f.fileId);
    const res = await patchCover(
      a.userId,
      framed(f.fileId, { coverFit: "fit", coverFocusX: 10, coverZoom: 2 }),
    );
    expect(res.status).toBe(200);
    expect((await res.json()).website).toMatchObject({
      coverFit: "fit",
      coverFocusX: 10,
      coverZoom: 2,
    });
    const w = (await Wedding.findById(a.weddingId).lean())!;
    expect([w.coverFit, w.coverFocusX, w.coverZoom]).toEqual(["fit", 10, 2]);
    // Switching back sends the same numbers and finds them unchanged.
    const back = await patchCover(a.userId, framed(f.fileId, { coverFocusX: 10, coverZoom: 2 }));
    expect((await back.json()).website).toMatchObject({ coverFit: "fill", coverFocusX: 10 });
  });

  it("checks coverFit: only fill or fit; left out, the saved mode stays", async () => {
    const a = await member("admin");
    const f = await coverFile(a.userId);
    await putCover(a.userId, f.fileId);
    for (const bad of ["cover", "FIT", "", null, 1, true]) {
      const res = await patchCover(a.userId, framed(f.fileId, { coverFit: bad }));
      expect(res.status, String(bad)).toBe(400);
      expect(Object.keys((await res.json()).error.fields)).toEqual(["coverFit"]);
    }
    const body: Record<string, unknown> = framed(f.fileId);
    delete body.coverFit;
    // An older client sends only the numbers: it saves them and the mode is untouched.
    await patchCover(a.userId, framed(f.fileId, { coverFit: "fit" }));
    const old = await patchCover(a.userId, body);
    expect(old.status).toBe(200);
    const w = (await Wedding.findById(a.weddingId).lean())!;
    expect(w.coverFit).toBe("fit");
  });

  it("puts a replaced photo back to fill and clears the mode when the photo is removed", async () => {
    const a = await member("admin");
    const one = await coverFile(a.userId);
    const two = await coverFile(a.userId);
    await putCover(a.userId, one.fileId);
    await patchCover(a.userId, framed(one.fileId, { coverFit: "fit" }));
    // The same photo again keeps the mode.
    await putCover(a.userId, one.fileId);
    expect((await Wedding.findById(a.weddingId).lean())!.coverFit).toBe("fit");
    const replaced = await putCover(a.userId, two.fileId);
    expect((await replaced.json()).website).toMatchObject({ coverFit: "fill", coverZoom: 1 });
    expect((await Wedding.findById(a.weddingId).lean())!.coverFit).toBe("fill");
    await patchCover(a.userId, framed(two.fileId, { coverFit: "fit" }));
    expect((await (await delCover(a.userId)).json()).website.coverFit).toBe("fill");
    expect((await Wedding.findById(a.weddingId).lean())!.coverFit).toBeUndefined();
  });

  it("gives the public and preview answers the mode", async () => {
    const p = await published();
    const f = await coverFile(p.userId);
    await putCover(p.userId, f.fileId);
    await patchCover(p.userId, framed(f.fileId, { coverFit: "fit" }));
    expect((await (await pub(p.slug)).json()).wedding.coverFit).toBe("fit");
    const { getPreviewWebsite } = await import("@/modules/website/public");
    expect((await getPreviewWebsite(String(p.weddingId))).wedding.coverFit).toBe("fit");
  });

  it("refuses framing for a photo that is not the current cover, or when there is none", async () => {
    const a = await member("admin");
    const b = await member("admin");
    const one = await coverFile(a.userId);
    const two = await coverFile(a.userId);
    const theirs = await coverFile(b.userId);
    await putCover(b.userId, theirs.fileId);
    // No cover yet.
    expect((await patchCover(a.userId, framed(one.fileId))).status).toBe(400);
    await putCover(a.userId, one.fileId);
    await putCover(a.userId, two.fileId);
    // The photo that was replaced, another wedding's photo, an unknown id.
    for (const id of [one.fileId, theirs.fileId, String(new Types.ObjectId())]) {
      const res = await patchCover(a.userId, framed(id));
      expect(res.status, id).toBe(400);
      expect((await res.json()).error.fields.fileId).toBeTruthy();
    }
    const mine = (await Wedding.findById(a.weddingId).lean())!;
    expect(mine.coverFocusX).toBe(50);
    expect((await Wedding.findById(b.weddingId).lean())!.coverFocusX).toBe(50);
  });

  it("needs a login and a wedding", async () => {
    const a = await member("admin");
    const f = await coverFile(a.userId);
    await putCover(a.userId, f.fileId);
    const none = await send(coverPatch, "/api/wedding/website/cover", {
      method: "PATCH",
      body: framed(f.fileId),
    });
    expect(none.status).toBe(401);
  });

  it("resets the framing when the photo is replaced and clears it when removed", async () => {
    const a = await member("admin");
    const one = await coverFile(a.userId);
    const two = await coverFile(a.userId);
    await putCover(a.userId, one.fileId);
    await patchCover(a.userId, framed(one.fileId));
    // The same photo again keeps the framing: nothing was replaced.
    await putCover(a.userId, one.fileId);
    expect((await Wedding.findById(a.weddingId).lean())!.coverZoom).toBe(1.5);
    const replaced = await putCover(a.userId, two.fileId);
    expect((await replaced.json()).website).toMatchObject({
      coverFocusX: 50,
      coverFocusY: 35,
      coverZoom: 1,
    });
    await patchCover(a.userId, framed(two.fileId, { coverZoom: 2 }));
    const gone = await delCover(a.userId);
    expect((await gone.json()).website).toMatchObject({ coverFocusX: 50, coverZoom: 1 });
    const w = (await Wedding.findById(a.weddingId).lean())!;
    expect([w.coverFocusX, w.coverFocusY, w.coverZoom]).toEqual([undefined, undefined, undefined]);
  });

  it("puts the framing in the public and preview answers and nothing private with it", async () => {
    const p = await published();
    const f = await coverFile(p.userId);
    await putCover(p.userId, f.fileId);
    await patchCover(p.userId, framed(f.fileId));
    const body = await (await pub(p.slug)).json();
    expect(body.wedding).toMatchObject({ coverFocusX: 40, coverFocusY: 20, coverZoom: 1.5 });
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
        "hostsLine",
        "secondaryLanguage",
        "secondaryNames",
        "showCountdown",
        "symbol",
        "groomName",
        "theme",
        "weddingDate",
      ].sort(),
    );
    const { getPreviewWebsite } = await import("@/modules/website/public");
    expect((await getPreviewWebsite(String(p.weddingId))).wedding).toMatchObject({
      coverFocusX: 40,
      coverZoom: 1.5,
    });
  });

  it("refuses another wedding's file, a receipt, a pending file and unknown ids alike", async () => {
    const a = await member("admin");
    const b = await member("admin");
    const theirs = await coverFile(b.userId);
    const receipt = await send(uploadUrlRoute, "/api/files/upload-url", {
      method: "POST",
      userId: a.userId,
      body: { purpose: "receipt", contentType: "image/jpeg", sizeBytes: 100, fileName: "r.jpg" },
    });
    const { fileId: receiptId } = await receipt.json();
    const pendingRes = await send(uploadUrlRoute, "/api/files/upload-url", {
      method: "POST",
      userId: a.userId,
      body: { purpose: "cover", contentType: "image/png", sizeBytes: 100, fileName: "p.png" },
    });
    const { fileId: pendingId } = await pendingRes.json();
    const bodies = new Set<string>();
    for (const id of [theirs.fileId, receiptId, pendingId, String(new Types.ObjectId())]) {
      const res = await putCover(a.userId, id);
      expect(res.status, String(id)).toBe(400);
      bodies.add(JSON.stringify(await res.json()));
    }
    // Whatever is wrong with the file, the answer is the same.
    expect(bodies.size).toBe(1);
    for (const junk of ["zzz", 7, null]) expect((await putCover(a.userId, junk)).status).toBe(400);
    expect((await Wedding.findById(a.weddingId).lean())!.coverFileId).toBeUndefined();
    expect((await FileRecord.findById(theirs.fileId))!.attachedAt).toBeUndefined();
    // A file already used as a cover is refused for another wedding too.
    const mine = await coverFile(a.userId);
    await putCover(a.userId, mine.fileId);
    expect((await putCover(b.userId, mine.fileId)).status).toBe(400);
  });

  it("limits cover uploads to 5 MB and to JPEG, PNG and WebP", async () => {
    const a = await member("admin");
    const ask = (over: Record<string, unknown>) =>
      send(uploadUrlRoute, "/api/files/upload-url", {
        method: "POST",
        userId: a.userId,
        body: {
          purpose: "cover",
          contentType: "image/jpeg",
          sizeBytes: 1000,
          fileName: "c.jpg",
          ...over,
        },
      });
    expect((await ask({ sizeBytes: 5 * 1024 * 1024 })).status).toBe(201);
    expect((await ask({ sizeBytes: 5 * 1024 * 1024 + 1 })).status).toBe(413);
    expect((await ask({ contentType: "image/webp", fileName: "c.webp" })).status).toBe(201);
    expect((await ask({ contentType: "image/gif", fileName: "c.gif" })).status).toBe(400);
    expect((await ask({ contentType: "application/pdf", fileName: "c.pdf" })).status).toBe(400);
    expect((await ask({ contentType: "image/svg+xml", fileName: "c.svg" })).status).toBe(400);
  });

  it("keeps cover objects in the wedding's own folder", async () => {
    const a = await member("admin");
    const f = await coverFile(a.userId);
    expect(f.key).toContain(`weddings/${a.weddingId}/cover/`);
  });

  it("needs a login", async () => {
    const put = await send(coverPut, "/api/wedding/website/cover", {
      method: "PUT",
      body: { fileId: "x" },
    });
    const del = await send(coverDelete, "/api/wedding/website/cover", { method: "DELETE" });
    expect([put.status, del.status]).toEqual([401, 401]);
  });
});

describe("GET /api/public/w/:slug", () => {
  it("returns exactly the allowed keys, at the wedding and event level", async () => {
    const p = await published();
    const f = await coverFile(p.userId);
    await putCover(p.userId, f.fileId);
    const res = await pub(p.slug);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(Object.keys(data).sort()).toEqual(["events", "wedding"]);
    expect(Object.keys(data.wedding).sort()).toEqual(
      [
        "blessingLine",
        "brideName",
        "coverFit",
        "coverFocusX",
        "coverFocusY",
        "coverUrl",
        "coverZoom",
        "galleryEnabled",
        "hostsLine",
        "secondaryLanguage",
        "secondaryNames",
        "showCountdown",
        "symbol",
        "groomName",
        "theme",
        "weddingDate",
      ].sort(),
    );
    expect(Object.keys(data.events[0]).sort()).toEqual(
      [
        "address",
        "date",
        "dressCode",
        "isLiveNow",
        "mapLink",
        "name",
        "time",
        "type",
        "venueName",
        "youtubeEmbedUrl",
      ].sort(),
    );
    expect(data.events[0]).toMatchObject({
      name: "Muhurtham",
      date: "2027-02-14",
      time: "09:30",
      venueName: "Rose Hall",
      youtubeEmbedUrl: EMBED,
    });
    expect(data.wedding).toMatchObject({
      brideName: "Priya",
      groomName: "Ravi",
      theme: "kalyanam",
    });
    expect(data.wedding.coverUrl).toMatch(
      /^\/api\/public\/w\/priya-and-ravi\/cover\?v=[0-9a-f]{10}$/,
    );
  });

  it("omits optional event fields that are not set, and the cover when there is none", async () => {
    const p = await published();
    await Event.deleteMany({ weddingId: p.weddingId });
    await addEvent(p.weddingId, { address: undefined, dressCode: undefined, mapLink: undefined });
    const data = await (await pub(p.slug)).json();
    expect(Object.keys(data.events[0]).sort()).toEqual(
      ["date", "isLiveNow", "name", "time", "type", "venueName"].sort(),
    );
    expect(data.wedding.coverUrl).toBeNull();
  });

  it("lists events in date and time order", async () => {
    const p = await published();
    await addEvent(p.weddingId, { name: "Haldi", date: "2027-02-13", time: "10:00" });
    await addEvent(p.weddingId, { name: "Sangeet", date: "2027-02-13", time: "18:00" });
    const data = await (await pub(p.slug)).json();
    expect(data.events.map((e: { name: string }) => e.name)).toEqual([
      "Haldi",
      "Sangeet",
      "Muhurtham",
    ]);
  });

  it("leaks none of the wedding's private data, ids or storage details", async () => {
    const p = await published();
    const f = await coverFile(p.userId);
    await putCover(p.userId, f.fileId);
    const ev = (await Event.findOne({ weddingId: p.weddingId }))!;
    await Guest.create({
      weddingId: p.weddingId,
      name: "SECRET GUEST NAME",
      email: "secret.guest@example.com",
      phone: "+919876543210",
      eventIds: [ev._id],
      inviteTokenHash: "h".repeat(64),
      inviteTokenEnc: "enc-token-value",
    });
    await Vendor.create({
      weddingId: p.weddingId,
      name: "SECRET VENDOR",
      category: "photography",
      city: "SecretCity",
    });
    await Task.create({
      weddingId: p.weddingId,
      title: "SECRET TASK",
      assigneeId: p.userId,
      dueDate: "2027-01-01",
      createdBy: p.userId,
    });
    const res = await pub(p.slug);
    const text = JSON.stringify(await res.json()).toLowerCase();
    const headers = JSON.stringify([...res.headers.entries()]).toLowerCase();
    for (const secret of [
      "SECRET",
      "9876543210",
      "enc-token-value",
      "PRIVATE NOTE",
      "SecretCity",
      String(p.weddingId),
      String(p.userId),
      String(ev._id),
      f.fileId,
      f.key,
      "storage.test",
      "objectKey",
      "bucket",
      "_id",
      "token",
      "email",
      "phone",
      "rsvp",
      "member",
    ]) {
      expect(text, secret).not.toContain(secret.toLowerCase());
      expect(headers, secret).not.toContain(secret.toLowerCase());
    }
  });

  it("answers an unknown and an unpublished address identically", async () => {
    const a = await member("admin");
    await Wedding.updateOne(
      { _id: a.weddingId },
      { slug: "hidden-wedding", websitePublished: false },
    );
    const strip = async (res: Response) => ({
      status: res.status,
      body: await res.text(),
      headers: [...res.headers.entries()]
        .filter(([k]) => !["content-length", "date"].includes(k))
        .sort(),
    });
    const unpublished = await strip(await pub("hidden-wedding"));
    const unknown = await strip(await pub("no-such-wedding"));
    const malformed = await strip(await pub("Not A Slug!"));
    expect(unpublished.status).toBe(404);
    expect(unpublished).toEqual(unknown);
    expect(unpublished).toEqual(malformed);
    expect(unpublished.body).not.toContain("hidden-wedding");
    expect(unpublished.body).toContain("WEDDING_NOT_FOUND");
    expect(Object.fromEntries(unpublished.headers)["cache-control"]).toBe("no-store");
  });

  it("answers 404 for a different case or spacing of a real address", async () => {
    const p = await published();
    for (const variant of ["PRIYA-AND-RAVI", "%20priya-and-ravi", "priya-and-ravi%20"]) {
      expect((await pub(variant)).status, variant).toBe(404);
    }
    expect((await pub(p.slug)).status).toBe(200);
  });

  it("does not limit requests that carry no address, so guests can't lock each other out", async () => {
    const p = await published();
    const noAddress = () => send(publicSiteRoute, `/api/public/w/${p.slug}`, {}, { slug: p.slug });
    for (let i = 0; i < 125; i++) expect((await noAddress()).status).toBe(200);
  });

  it("needs no login and no Origin header", async () => {
    const p = await published();
    const res = await send(
      publicSiteRoute,
      `/api/public/w/${p.slug}`,
      { origin: null },
      { slug: p.slug },
    );
    expect(res.status).toBe(200);
  });

  it("is cached for at most a minute and is marked noindex", async () => {
    const p = await published();
    const res = await pub(p.slug);
    expect(res.headers.get("cache-control")).toBe("public, max-age=0, s-maxage=60");
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect((await pub("nothing-here")).headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it("does not pass on a map link that is not https, nor a saved bad live link", async () => {
    const p = await published();
    await Event.collection.updateMany(
      { weddingId: p.weddingId },
      { $set: { mapLink: "javascript:alert(1)", youtubeLink: "https://evil.example/x" } },
    );
    const e = (await (await pub(p.slug)).json()).events[0];
    expect(e.mapLink).toBeUndefined();
    expect(e.youtubeEmbedUrl).toBeUndefined();
    expect(e.isLiveNow).toBe(false);
  });

  it("shows only this wedding's events", async () => {
    const p = await published();
    const other = await member("admin");
    await addEvent(other.weddingId, { name: "Someone else's event" });
    const text = JSON.stringify(await (await pub(p.slug)).json());
    expect(text).not.toContain("Someone else");
  });

  it("is limited to 120 reads a minute per address, counting each address on its own", async () => {
    const p = await published();
    for (let i = 0; i < 120; i++) await pub(p.slug, "7.7.7.7");
    const res = await pub(p.slug, "7.7.7.7");
    expect(res.status).toBe(429);
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect((await pub(p.slug, "7.7.7.8")).status).toBe(200);
    expect((await pubCover(p.slug, "7.7.7.7")).status).toBe(429);
  });
});

describe("live now", () => {
  const at = (iso: string) => new Date(iso);
  it("runs from 30 minutes before the start (IST) to 6 hours after", () => {
    // 09:30 IST is 04:00 UTC.
    expect(isLiveNow("2027-02-14", "09:30", at("2027-02-14T03:29:00Z"))).toBe(false);
    expect(isLiveNow("2027-02-14", "09:30", at("2027-02-14T03:30:00Z"))).toBe(true);
    expect(isLiveNow("2027-02-14", "09:30", at("2027-02-14T04:00:00Z"))).toBe(true);
    expect(isLiveNow("2027-02-14", "09:30", at("2027-02-14T10:00:00Z"))).toBe(true);
    expect(isLiveNow("2027-02-14", "09:30", at("2027-02-14T10:01:00Z"))).toBe(false);
    expect(isLiveNow("garbage", "09:30", at("2027-02-14T04:00:00Z"))).toBe(false);
  });

  it("shows in the public answer only for an event with a live link", async () => {
    const p = await published();
    await Event.deleteMany({ weddingId: p.weddingId });
    await addEvent(p.weddingId, { name: "With link", youtubeLink: WATCH });
    await addEvent(p.weddingId, { name: "No link" });
    const { getPublicWebsite } = await import("@/modules/website/public");
    const data = await getPublicWebsite(p.slug, at("2027-02-14T04:00:00Z"));
    expect(Object.fromEntries(data.events.map((e) => [e.name, e.isLiveNow]))).toEqual({
      "With link": true,
      "No link": false,
    });
  });
});

describe("GET /api/public/w/:slug/cover", () => {
  it("streams the photo with safe headers and no key", async () => {
    const p = await published();
    const f = await coverFile(p.userId);
    await putCover(p.userId, f.fileId);
    const res = await pubCover(p.slug);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/jpeg");
    expect(Array.from(new Uint8Array(await res.arrayBuffer()))).toEqual([
      0xff, 0xd8, 0xff, 0xe0, 1, 2, 3,
    ]);
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(res.headers.get("cache-control")).toContain("s-maxage=60");
    expect(res.headers.get("content-security-policy")).toContain("sandbox");
    const headers = JSON.stringify([...res.headers.entries()]);
    expect(headers).not.toContain(f.key);
    expect(headers).not.toContain("storage.test");
  });

  it("answers 404 when the website is unpublished, unknown, or has no cover", async () => {
    const p = await published();
    expect((await pubCover(p.slug)).status).toBe(404); // no cover yet
    const f = await coverFile(p.userId);
    await putCover(p.userId, f.fileId);
    expect((await pubCover(p.slug)).status).toBe(200);
    await unpublish(p.userId);
    const hidden = await pubCover(p.slug);
    expect(hidden.status).toBe(404);
    expect(hidden.headers.get("cache-control")).toBe("no-store");
    expect(await hidden.text()).toBe(await (await pubCover("no-such-site")).text());
  });

  it("answers 404 when the object is gone or the file is not a finished cover of this wedding", async () => {
    const p = await published();
    const f = await coverFile(p.userId);
    await putCover(p.userId, f.fileId);
    store.objects.delete(f.key);
    expect((await pubCover(p.slug)).status).toBe(404);
    store.objects.set(f.key, { size: 1, contentType: "image/jpeg" });
    await FileRecord.updateOne({ _id: f.fileId }, { purpose: "receipt" });
    expect((await pubCover(p.slug)).status).toBe(404);
    await FileRecord.updateOne(
      { _id: f.fileId },
      { purpose: "cover", weddingId: new Types.ObjectId() },
    );
    expect((await pubCover(p.slug)).status).toBe(404);
    // The page data does not offer a cover either.
    expect((await (await pub(p.slug)).json()).wedding.coverUrl).toBeNull();
  });
});

describe("search engines", () => {
  it("sends noindex, nofollow from the helpers", () => {
    expect(NOINDEX).toBe("noindex, nofollow");
    expect(noindexHeaders()).toEqual({ "X-Robots-Tag": "noindex, nofollow" });
    expect(noindexMetadata.robots).toEqual({ index: false, follow: false });
  });

  it("disallows the website, invitation, upload and API paths in robots.txt", () => {
    const rules = robots().rules as { userAgent: string; disallow: string[] };
    expect(rules.userAgent).toBe("*");
    for (const path of ["/w/", "/i/", "/u/", "/api/"]) expect(rules.disallow).toContain(path);
    expect(rules.disallow).toEqual(ROBOTS_DISALLOW);
  });

  it("makes next.config send X-Robots-Tag for the website, invitation, upload and public API paths", async () => {
    const entries = await nextConfig.headers!();
    for (const source of ["/w/:path*", "/i/:path*", "/u/:path*", "/api/public/:path*"]) {
      const entry = entries.find((e) => e.source === source);
      expect(entry, source).toBeTruthy();
      expect(entry!.headers).toContainEqual({ key: "X-Robots-Tag", value: "noindex, nofollow" });
    }
  });
});

describe("cascades", () => {
  it("deleting an event removes its live link (it is a field of the event)", async () => {
    const a = await member("admin");
    const ev = await addEvent(a.weddingId, { youtubeLink: WATCH });
    const res = await send(
      deleteEventRoute,
      `/api/events/${ev._id}`,
      { method: "DELETE", userId: a.userId },
      { id: String(ev._id) },
    );
    expect(res.status).toBe(204);
    expect(await Event.countDocuments({ _id: ev._id })).toBe(0);
    expect((await (await site(a.userId)).json()).website.liveLinks).toEqual([]);
  });

  it("deleting the wedding removes the settings, the cover record and its object", async () => {
    const a = await member("admin");
    const b = await member("admin");
    const mine = await coverFile(a.userId);
    const theirs = await coverFile(b.userId);
    await putCover(a.userId, mine.fileId);
    await putCover(b.userId, theirs.fileId);
    const res = await send(deleteWeddingRoute, "/api/wedding", {
      method: "DELETE",
      userId: a.userId,
      body: { confirmSlug: await slugOf(a.weddingId) },
    });
    expect(res.status).toBe(204);
    expect(await Wedding.countDocuments({ _id: a.weddingId })).toBe(0);
    expect(await FileRecord.countDocuments({ _id: mine.fileId })).toBe(0);
    expect(store.objects.has(mine.key)).toBe(false);
    // The other wedding keeps its cover.
    expect(store.objects.has(theirs.key)).toBe(true);
    expect(await FileRecord.countDocuments({ _id: theirs.fileId })).toBe(1);
  });
});
