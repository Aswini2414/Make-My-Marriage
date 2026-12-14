import { inflateRawSync } from "node:zlib";
import mongoose, { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DELETE as deleteEventRoute } from "@/app/api/events/[id]/route";
import { GET as impactRoute } from "@/app/api/events/[id]/delete-impact/route";
import { POST as createExpenseRoute } from "@/app/api/expenses/route";
import { GET as listExpensesRoute } from "@/app/api/expenses/route";
import { GET as exportExpensesRoute } from "@/app/api/expenses/export/route";
import { GET as browseRoute } from "@/app/api/shared-vendors/route";
import { POST as addRoute } from "@/app/api/shared-vendors/[id]/add/route";
import { GET as citiesRoute } from "@/app/api/shared-vendors/cities/route";
import { POST as reportRoute } from "@/app/api/shared-vendors/[id]/report/route";
import { GET as exportRoute } from "@/app/api/vendors/export/route";
import { GET as mapsRoute } from "@/app/api/vendors/maps-search-link/route";
import { GET as optionsRoute } from "@/app/api/vendors/options/route";
import { GET as listRoute, POST as createRoute } from "@/app/api/vendors/route";
import {
  DELETE as deleteRoute,
  GET as getRoute,
  PATCH as patchRoute,
} from "@/app/api/vendors/[id]/route";
import { POST as shareRoute } from "@/app/api/vendors/[id]/share/route";
import { GET as summaryRoute } from "@/app/api/vendors/summary/route";
import { DELETE as deleteWeddingRoute } from "@/app/api/wedding/route";
import { Event } from "@/modules/events/model";
import { RateLimit } from "@/lib/rate-limit";
import { Wedding } from "@/modules/weddings/model";
import type { ExpenseItem } from "@/modules/money/types";
import { SharedVendor, Vendor } from "@/modules/vendors/model";
import { topVendorCity } from "@/modules/vendors/service";
import {
  createVendorSchema,
  isGoogleMapsUrl,
  mapsSearchUrl,
  parseHttpsUrl,
  updateVendorSchema,
} from "@/modules/vendors/schema";
import type {
  SharedVendorList,
  VendorDetail,
  VendorItem,
  VendorList,
} from "@/modules/vendors/types";
import { DIRECTORY_ENTRIES, SAMPLE_VENDORS } from "../../scripts/seed-data/vendors";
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

async function setup() {
  const admin = await createMember("admin");
  const weddingId = admin.weddingId;
  const userId = String(admin.user._id);
  const event = async (name: string) =>
    String(
      (
        await Event.create({
          weddingId,
          name,
          type: "Haldi",
          date: "2027-02-11",
          time: "10:00",
          venueName: "Home",
        })
      )._id,
    );
  return { weddingId, userId, event };
}

const vendorBody = (extra: Record<string, unknown> = {}) => ({
  name: "Lens & Light",
  category: "photography",
  city: "hyderabad",
  phone: "9848012345",
  ...extra,
});
async function vendor(userId: string, extra: Record<string, unknown> = {}) {
  const res = await send(createRoute, "/api/vendors", {
    method: "POST",
    userId,
    body: vendorBody(extra),
  });
  expect(res.status).toBe(201);
  return (await res.json()).vendor as VendorItem;
}
const patch = (userId: string, id: string, body: unknown) =>
  send(patchRoute, `/api/vendors/${id}`, { method: "PATCH", userId, body }, id);
const share = (userId: string, id: string) =>
  send(shareRoute, `/api/vendors/${id}/share`, { method: "POST", userId }, id);
const browse = async (userId: string, query = "?category=photography&city=Hyderabad") => {
  const res = await send(browseRoute, `/api/shared-vendors${query}`, { userId });
  expect(res.status).toBe(200);
  return (await res.json()) as SharedVendorList;
};
const addEntry = (userId: string, id: string) =>
  send(addRoute, `/api/shared-vendors/${id}/add`, { method: "POST", userId }, id);
const report = (userId: string, id: string) =>
  send(reportRoute, `/api/shared-vendors/${id}/report`, { method: "POST", userId }, id);
const get = async (userId: string, id: string) => {
  const res = await send(getRoute, `/api/vendors/${id}`, { userId }, id);
  expect(res.status).toBe(200);
  return (await res.json()).vendor as VendorDetail;
};
const addExpense = (userId: string, extra: Record<string, unknown>) =>
  send(createExpenseRoute, "/api/expenses", {
    method: "POST",
    userId,
    body: {
      amountPaise: 1_000_000,
      date: "2027-01-20",
      category: "photography_video",
      paidBy: "Ravi",
      mode: "upi",
      ...extra,
    },
  });

describe("vendor validation", () => {
  it("accepts only https links, and Google Maps links for the map", () => {
    for (const bad of [
      "javascript:alert(1)",
      "data:text/html,hi",
      "http://example.com",
      "https://user:pw@example.com",
      "https://example.com:8080",
      "https://127.0.0.1/x",
      "https://localhost/x",
      "https://intranet/x",
      "not a url",
    ]) {
      expect(parseHttpsUrl(bad), bad).toBeNull();
    }
    for (const good of [
      "https://www.google.com/maps/place/x",
      "https://google.com/maps?q=x",
      "https://maps.google.com/?q=x",
      "https://maps.app.goo.gl/abc",
      "https://goo.gl/maps/abc",
    ]) {
      expect(isGoogleMapsUrl(parseHttpsUrl(good)!), good).toBe(true);
    }
    for (const notMaps of [
      "https://example.com/maps",
      "https://www.google.com/search?q=x",
      "https://evil.com/?https://maps.google.com",
    ]) {
      expect(isGoogleMapsUrl(parseHttpsUrl(notMaps)!), notMaps).toBe(false);
      expect(createVendorSchema.safeParse(vendorBody({ mapsLink: notMaps })).success).toBe(false);
    }
    expect(createVendorSchema.safeParse(vendorBody({ websiteLink: "http://a.com" })).success).toBe(
      false,
    );
    expect(
      createVendorSchema.safeParse(vendorBody({ websiteLink: "https://a.example.com" })).success,
    ).toBe(true);
  });

  it("normalises the phone and city, and checks email, quote, status and length", () => {
    const ok = createVendorSchema.parse(vendorBody({ city: "  navi   mumbai ", email: "A@B.COM" }));
    expect(ok.phone).toBe("+91 98480 12345");
    expect(ok.city).toBe("Navi Mumbai");
    expect(ok.email).toBe("a@b.com");
    const bad = (extra: Record<string, unknown>) =>
      createVendorSchema.safeParse(vendorBody(extra)).success;
    expect(bad({ phone: "12" })).toBe(false);
    expect(bad({ email: "nope" })).toBe(false);
    expect(bad({ quotePaise: 0 })).toBe(false);
    expect(bad({ quotePaise: 1 })).toBe(true);
    expect(bad({ quotePaise: 100_000_000_000 })).toBe(true);
    expect(bad({ quotePaise: 100_000_000_001 })).toBe(false);
    expect(bad({ status: "maybe" })).toBe(false);
    expect(bad({ name: "x".repeat(121) })).toBe(false);
    expect(bad({ quoteNote: "x".repeat(201) })).toBe(false);
    expect(bad({ notes: "x".repeat(1001) })).toBe(false);
    expect(bad({ name: "bad\u0000name" })).toBe(false);
    expect(updateVendorSchema.safeParse({}).success).toBe(false);
    expect(updateVendorSchema.parse({ phone: "" }).phone).toBeNull();
  });

  it("answers the documented error shape", async () => {
    const s = await setup();
    const res = await send(createRoute, "/api/vendors", {
      method: "POST",
      userId: s.userId,
      body: vendorBody({ name: "", phone: "1" }),
    });
    expect(res.status).toBe(400);
    const error = await errorOf(res);
    expect(error.code).toBe("VALIDATION_FAILED");
    expect(Object.keys(error.fields!).sort()).toEqual(["name", "phone"]);
  });

  it("rejects an unknown category and events from another wedding", async () => {
    const s = await setup();
    const other = await setup();
    const res = await send(createRoute, "/api/vendors", {
      method: "POST",
      userId: s.userId,
      body: vendorBody({ category: "dragons" }),
    });
    expect((await errorOf(res)).code).toBe("UNKNOWN_CATEGORY");
    const foreign = await other.event("Haldi");
    const res2 = await send(createRoute, "/api/vendors", {
      method: "POST",
      userId: s.userId,
      body: vendorBody({ eventIds: [foreign] }),
    });
    expect(res2.status).toBe(400);
    expect((await errorOf(res2)).fields).toHaveProperty("eventIds");
    expect(await Vendor.countDocuments()).toBe(0);
  });
});

describe("my vendors", () => {
  it("creates, lists with filters and status counts, updates and gets one", async () => {
    const s = await setup();
    const haldi = await s.event("Haldi");
    const a = await vendor(s.userId, { quotePaise: 500_000, eventIds: [haldi] });
    await vendor(s.userId, {
      name: "Annapurna",
      category: "catering",
      phone: undefined,
      status: "booked",
    });
    expect(a.status).toBe("shortlisted");
    expect(a.city).toBe("Hyderabad");
    expect(a.eventNames).toEqual(["Haldi"]);
    expect(a.leftToPayPaise).toBe(500_000);

    const all = (await (
      await send(listRoute, "/api/vendors", { userId: s.userId })
    ).json()) as VendorList;
    expect(all.count).toBe(2);
    expect(all.statusCounts).toEqual({ shortlisted: 1, contacted: 0, booked: 1, rejected: 0 });
    const cat = (await (
      await send(listRoute, "/api/vendors?category=catering", { userId: s.userId })
    ).json()) as VendorList;
    expect(cat.items.map((v) => v.name)).toEqual(["Annapurna"]);
    // The status counts follow the other filters, not the status itself.
    expect(cat.statusCounts.booked).toBe(1);
    expect(cat.statusCounts.shortlisted).toBe(0);
    const found = (await (
      await send(listRoute, "/api/vendors?q=lens", { userId: s.userId })
    ).json()) as VendorList;
    expect(found.items).toHaveLength(1);
    const none = (await (
      await send(listRoute, "/api/vendors?q=.*", { userId: s.userId })
    ).json()) as VendorList;
    expect(none.items).toHaveLength(0);

    const res = await patch(s.userId, a.id, { status: "booked", quotePaise: null, notes: "ok" });
    const updated = (await res.json()).vendor as VendorItem;
    expect(updated.status).toBe("booked");
    expect(updated.quotePaise).toBeUndefined();
    expect(updated.notes).toBe("ok");
    expect((await get(s.userId, a.id)).expenses).toEqual([]);
  });

  it("counts paid and left to pay from linked expenses, newest first", async () => {
    const s = await setup();
    const v = await vendor(s.userId, { quotePaise: 2_500_000 });
    expect((await addExpense(s.userId, { vendorId: v.id, date: "2027-01-10" })).status).toBe(201);
    expect((await addExpense(s.userId, { vendorId: v.id, date: "2027-01-25" })).status).toBe(201);
    const one = await get(s.userId, v.id);
    expect(one.paidPaise).toBe(2_000_000);
    expect(one.leftToPayPaise).toBe(500_000);
    expect(one.expenses.map((e) => e.date)).toEqual(["2027-01-25", "2027-01-10"]);
    expect(one.expenseCount).toBe(2);
    // Paying more than the quote never shows a negative balance.
    await addExpense(s.userId, { vendorId: v.id, amountPaise: 9_000_000 });
    expect((await get(s.userId, v.id)).leftToPayPaise).toBe(0);
    const summary = await (
      await send(summaryRoute, "/api/vendors/summary", { userId: s.userId })
    ).json();
    expect(summary).toMatchObject({ vendorCount: 1, totalPaidPaise: 11_000_000 });
  });

  it("lists this wedding's cities and categories", async () => {
    const s = await setup();
    await vendor(s.userId);
    await vendor(s.userId, { name: "B", category: "venue", city: "Chennai", phone: undefined });
    const res = await send(optionsRoute, "/api/vendors/options", { userId: s.userId });
    expect(await res.json()).toEqual({
      cities: ["Chennai", "Hyderabad"],
      categories: ["photography", "venue"],
    });
  });

  it("keeps expenses, with the vendor's name, when the vendor is deleted", async () => {
    const s = await setup();
    const v = await vendor(s.userId);
    const created = (await (await addExpense(s.userId, { vendorId: v.id })).json())
      .expense as ExpenseItem;
    expect(created.vendorName).toBe("Lens & Light");
    expect(
      (
        await send(
          deleteRoute,
          `/api/vendors/${v.id}`,
          { method: "DELETE", userId: s.userId },
          v.id,
        )
      ).status,
    ).toBe(204);
    const list = await (
      await send(listExpensesRoute, "/api/expenses", { userId: s.userId })
    ).json();
    expect(list.items).toHaveLength(1);
    expect(list.items[0].vendorId).toBeUndefined();
    expect(list.items[0].vendorName).toBe("Lens & Light");
  });

  it("editing an expense with the same vendor leaves the vendor and the name copy alone", async () => {
    const s = await setup();
    const v = await vendor(s.userId);
    const e = (await (await addExpense(s.userId, { vendorId: v.id })).json())
      .expense as ExpenseItem;
    const before = (await Vendor.findById(v.id).lean())!.updatedAt;
    await new Promise((r) => setTimeout(r, 20));
    const { PATCH } = await import("@/app/api/expenses/[id]/route");
    const res = await send(
      PATCH,
      `/api/expenses/${e.id}`,
      { method: "PATCH", userId: s.userId, body: { vendorId: v.id, note: "edited" } },
      e.id,
    );
    expect(res.status).toBe(200);
    expect(((await res.json()).expense as ExpenseItem).vendorName).toBe("Lens & Light");
    expect((await Vendor.findById(v.id).lean())!.updatedAt).toEqual(before);
  });

  it("only links expenses to this wedding's vendors", async () => {
    const s = await setup();
    const other = await setup();
    const theirs = await vendor(other.userId);
    const res = await addExpense(s.userId, { vendorId: theirs.id });
    expect(res.status).toBe(400);
    expect((await errorOf(res)).fields).toHaveProperty("vendorId");
    const mine = await vendor(s.userId);
    const ok = (await (await addExpense(s.userId, { vendorId: mine.id })).json())
      .expense as ExpenseItem;
    const cleared = await send(
      (await import("@/app/api/expenses/[id]/route")).PATCH,
      `/api/expenses/${ok.id}`,
      { method: "PATCH", userId: s.userId, body: { vendorId: null } },
      ok.id,
    );
    expect(((await cleared.json()).expense as ExpenseItem).vendorName).toBeUndefined();
    const filtered = await (
      await send(listExpensesRoute, `/api/expenses?vendorId=${mine.id}`, { userId: s.userId })
    ).json();
    expect(filtered.items).toHaveLength(0);
  });

  it("removes a deleted event from vendors, and the impact count is real", async () => {
    const s = await setup();
    const haldi = await s.event("Haldi");
    const v = await vendor(s.userId, { eventIds: [haldi] });
    const impact = await send(
      impactRoute,
      `/api/events/${haldi}/delete-impact`,
      { userId: s.userId },
      haldi,
    );
    expect((await impact.json()).vendors).toBe(1);
    const res = await send(
      deleteEventRoute,
      `/api/events/${haldi}`,
      { method: "DELETE", userId: s.userId },
      haldi,
    );
    expect(res.status).toBe(204);
    expect((await get(s.userId, v.id)).eventIds).toEqual([]);
  });

  it("exports to Excel without formulas and without the notes", async () => {
    const s = await setup();
    await vendor(s.userId, { name: "=HYPERLINK(1)", notes: "secret note", quotePaise: 100_000 });
    const res = await send(exportRoute, "/api/vendors/export", { userId: s.userId });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("spreadsheetml");
    const xml = unzipAll(Buffer.from(await res.arrayBuffer()));
    expect(xml).toContain("Contact person");
    expect(xml).toContain("&apos;=HYPERLINK(1)");
    expect(xml).not.toContain("secret note");
    expect(xml).toContain("+91 98480 12345");
    expect(xml).not.toContain("&apos;+91");
  });

  it("has a Vendor column in the expense export", async () => {
    const s = await setup();
    await addExpense(s.userId, {});
    const res = await send(exportExpensesRoute, "/api/expenses/export", { userId: s.userId });
    expect(unzipAll(Buffer.from(await res.arrayBuffer()))).toContain("Vendor");
  });

  it("builds an encoded Google Maps search link", async () => {
    const s = await setup();
    expect(mapsSearchUrl("photography", "Navi Mumbai")).toBe(
      "https://www.google.com/maps/search/?api=1&query=photography%20Navi%20Mumbai",
    );
    const res = await send(
      mapsRoute,
      "/api/vendors/maps-search-link?category=bridal_makeup&city=A%26B%3Dc",
      {
        userId: s.userId,
      },
    );
    expect((await res.json()).url).toBe(
      "https://www.google.com/maps/search/?api=1&query=bridal%20makeup%20A%26B%3Dc",
    );
    const bad = await send(mapsRoute, "/api/vendors/maps-search-link?category=x&city=Y", {
      userId: s.userId,
    });
    expect((await errorOf(bad)).code).toBe("UNKNOWN_CATEGORY");
  });
});

/** Every file of a small xlsx, inflated and joined (enough to look for text). */
function unzipAll(zip: Buffer): string {
  let out = "";
  let i = 0;
  while (i < zip.length - 4 && zip.readUInt32LE(i) === 0x04034b50) {
    const method = zip.readUInt16LE(i + 8);
    const size = zip.readUInt32LE(i + 18);
    const nameLen = zip.readUInt16LE(i + 26);
    const extraLen = zip.readUInt16LE(i + 28);
    const start = i + 30 + nameLen + extraLen;
    const data = zip.subarray(start, start + size);
    out += method === 8 ? inflateRawSync(data).toString("utf8") : data.toString("utf8");
    i = start + size;
  }
  return out;
}

describe("permissions", () => {
  it("needs a session and a wedding, and lets a Manager in", async () => {
    const s = await setup();
    const v = await vendor(s.userId);
    const loner = String((await createUser("loner", "loner@example.com"))._id);
    const manager = String((await createMember("manager", undefined, s.weddingId)).user._id);
    const calls: [unknown, string, string, string | undefined, unknown][] = [
      [listRoute, "/api/vendors", "GET", undefined, undefined],
      [createRoute, "/api/vendors", "POST", undefined, vendorBody()],
      [summaryRoute, "/api/vendors/summary", "GET", undefined, undefined],
      [optionsRoute, "/api/vendors/options", "GET", undefined, undefined],
      [exportRoute, "/api/vendors/export", "GET", undefined, undefined],
      [
        mapsRoute,
        "/api/vendors/maps-search-link?category=venue&city=X",
        "GET",
        undefined,
        undefined,
      ],
      [getRoute, "/api/vendors/x", "GET", v.id, undefined],
      [patchRoute, "/api/vendors/x", "PATCH", v.id, { notes: "n" }],
      [shareRoute, "/api/vendors/x/share", "POST", v.id, undefined],
      [browseRoute, "/api/shared-vendors?category=venue&city=X", "GET", undefined, undefined],
      [citiesRoute, "/api/shared-vendors/cities", "GET", undefined, undefined],
    ];
    for (const [route, path, method, id, body] of calls) {
      const none = await send(route, path, { method, body }, id);
      expect(none.status, `${method} ${path}`).toBe(401);
      const outside = await send(route, path, { method, body, userId: loner }, id);
      expect((await errorOf(outside)).code, `${method} ${path}`).toBe("NO_WORKSPACE");
      const ok = await send(route, path, { method, body, userId: manager }, id);
      expect(ok.status, `${method} ${path}`).toBeLessThan(300);
    }
  });

  it("answers 404 for another wedding's vendor, like a missing one", async () => {
    const s = await setup();
    const other = await setup();
    const theirs = await vendor(other.userId);
    const calls: [unknown, string, string, unknown][] = [
      [getRoute, "/api/vendors/x", "GET", undefined],
      [patchRoute, "/api/vendors/x", "PATCH", { notes: "mine now" }],
      [deleteRoute, "/api/vendors/x", "DELETE", undefined],
      [shareRoute, "/api/vendors/x/share", "POST", undefined],
    ];
    for (const [route, path, method, body] of calls) {
      const res = await send(route, path, { method, body, userId: s.userId }, theirs.id);
      expect(res.status, `${method} ${path}`).toBe(404);
      expect((await errorOf(res)).code).toBe("NOT_FOUND");
    }
    expect((await Vendor.findById(theirs.id))!.notes).toBeUndefined();
    const ghost = String(new Types.ObjectId());
    expect((await send(getRoute, "/api/vendors/x", { userId: s.userId }, ghost)).status).toBe(404);
  });
});

describe("the shared directory", () => {
  it("publishes only business details, and never shows who published", async () => {
    const s = await setup();
    const v = await vendor(s.userId, {
      contactPerson: "Suresh",
      email: "private@example.com",
      notes: "private note",
      quotePaise: 777_000,
      quoteNote: "private quote",
      status: "booked",
      sharedWithCommunity: true,
    });
    expect(v.sharedWithCommunity).toBe(true);
    const entry = (await SharedVendor.findOne().lean())!;
    expect(String(entry.addedByWeddingId)).toBe(String(s.weddingId));
    expect(entry.phone).toBe("+91 98480 12345");

    const other = await setup();
    const list = await browse(other.userId);
    expect(list.items).toHaveLength(1);
    expect(Object.keys(list.items[0]!).sort()).toEqual(
      ["category", "city", "id", "inMyList", "name", "phone", "useCount"].sort(),
    );
    const text = JSON.stringify(list);
    for (const secret of [
      String(s.weddingId),
      s.userId,
      "Suresh",
      "private",
      "777000",
      "booked",
      "addedByWeddingId",
      "reportedBy",
      "matchKey",
    ]) {
      expect(text, secret).not.toContain(secret);
    }
    const cities = await (
      await send(citiesRoute, "/api/shared-vendors/cities", { userId: other.userId })
    ).json();
    expect(cities).toEqual({ items: ["Hyderabad"] });
  });

  it("needs a phone or a maps link to publish", async () => {
    const s = await setup();
    const res = await send(createRoute, "/api/vendors", {
      method: "POST",
      userId: s.userId,
      body: vendorBody({ phone: undefined, sharedWithCommunity: true }),
    });
    expect((await errorOf(res)).code).toBe("SHARE_NEEDS_CONTACT");
    expect(await Vendor.countDocuments()).toBe(0);
  });

  it("shares later, refreshes, and unshares", async () => {
    const s = await setup();
    const v = await vendor(s.userId);
    const res = await share(s.userId, v.id);
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.vendor.sharedWithCommunity).toBe(true);
    // Sharing again changes nothing.
    expect((await share(s.userId, v.id)).status).toBe(200);
    expect(await SharedVendor.countDocuments()).toBe(1);

    await patch(s.userId, v.id, { name: "Lens & Light Studio", notes: "internal" });
    expect((await SharedVendor.findOne().lean())!.name).toBe("Lens & Light Studio");

    await patch(s.userId, v.id, { sharedWithCommunity: false });
    expect(await SharedVendor.countDocuments()).toBe(0);
    expect((await Vendor.findById(v.id).lean())!.sharedWithCommunity).toBe(false);
  });

  it("makes one entry when two weddings share the same business, owner only refreshes", async () => {
    const a = await setup();
    const b = await setup();
    const va = await vendor(a.userId, { sharedWithCommunity: true });
    const vb = await vendor(b.userId, { sharedWithCommunity: true, name: "lens & light" });
    expect(await SharedVendor.countDocuments()).toBe(1);
    const entry = (await SharedVendor.findOne().lean())!;
    expect(String(entry.addedByWeddingId)).toBe(String(a.weddingId));
    expect(vb.sharedVendorId).toBe(va.sharedVendorId);

    // The second wedding cannot rewrite the first one's listing.
    await patch(b.userId, vb.id, { websiteLink: "https://b.example.com", notes: "x" });
    const afterB = (await SharedVendor.findOne({ _id: entry._id }).lean())!;
    expect(afterB.websiteLink).toBeUndefined();

    // The owner stops sharing: the entry stays for the other wedding, now owned by it.
    await patch(a.userId, va.id, { sharedWithCommunity: false });
    const kept = (await SharedVendor.findOne().lean())!;
    expect(String(kept.addedByWeddingId)).toBe(String(b.weddingId));
    // The last sharer deleting the vendor removes the entry.
    await send(deleteRoute, `/api/vendors/${vb.id}`, { method: "DELETE", userId: b.userId }, vb.id);
    expect(await SharedVendor.countDocuments()).toBe(0);
  });

  it("copies an entry as shortlisted, once, and counts the use", async () => {
    const a = await setup();
    const b = await setup();
    await vendor(a.userId, { sharedWithCommunity: true, notes: "private", status: "booked" });
    const entry = (await browse(b.userId)).items[0]!;
    expect(entry.inMyList).toBe(false);
    const res = await addEntry(b.userId, entry.id);
    expect(res.status).toBe(201);
    const copy = (await res.json()).vendor as VendorItem;
    expect(copy.status).toBe("shortlisted");
    expect(copy.notes).toBeUndefined();
    expect(copy.sharedWithCommunity).toBe(false);
    expect((await browse(b.userId)).items[0]).toMatchObject({ inMyList: true, useCount: 2 });
    const again = await addEntry(b.userId, entry.id);
    expect(again.status).toBe(409);
    expect((await errorOf(again)).code).toBe("VENDOR_ALREADY_ADDED");
    // Deleting a copy never removes the entry.
    await send(
      deleteRoute,
      `/api/vendors/${copy.id}`,
      { method: "DELETE", userId: b.userId },
      copy.id,
    );
    expect(await SharedVendor.countDocuments()).toBe(1);
  });

  it("hides an entry once three different weddings report it, once each", async () => {
    const owner = await setup();
    await vendor(owner.userId, { sharedWithCommunity: true });
    const entry = (await SharedVendor.findOne().lean())!;
    const id = String(entry._id);
    const a = await setup();
    const b = await setup();
    const c = await setup();
    expect((await report(a.userId, id)).status).toBe(204);
    expect((await report(a.userId, id)).status).toBe(204);
    expect((await report(a.userId, id)).status).toBe(204);
    expect((await SharedVendor.findById(id).lean())!.hidden).toBe(false);
    await report(b.userId, id);
    expect((await browse(c.userId)).items).toHaveLength(1);
    await report(c.userId, id);
    expect((await SharedVendor.findById(id).lean())!.hidden).toBe(true);
    expect((await browse(c.userId)).items).toHaveLength(0);
    expect((await addEntry(c.userId, id)).status).toBe(404);
  });

  it("leaves no dangling link on a copy when the entry is taken back", async () => {
    const a = await setup();
    const b = await setup();
    const va = await vendor(a.userId, { sharedWithCommunity: true });
    const entry = (await browse(b.userId)).items[0]!;
    const copy = (await (await addEntry(b.userId, entry.id)).json()).vendor as VendorItem;
    expect(copy.sharedVendorId).toBe(entry.id);
    await patch(a.userId, va.id, { sharedWithCommunity: false });
    expect(await SharedVendor.countDocuments()).toBe(0);
    const kept = await get(b.userId, copy.id);
    expect(kept.sharedVendorId).toBeUndefined();
    expect(kept.name).toBe("Lens & Light");
  });

  it("browses every category and city when they are left out", async () => {
    const a = await setup();
    await vendor(a.userId, { sharedWithCommunity: true });
    await vendor(a.userId, {
      name: "Annapoorna",
      category: "catering",
      city: "Vijayawada",
      phone: "+91 90000 11111",
      sharedWithCommunity: true,
    });
    const b = await setup();
    expect((await browse(b.userId, "")).items).toHaveLength(2);
    expect((await browse(b.userId, "?category=catering")).items[0]!.name).toBe("Annapoorna");
    expect((await browse(b.userId, "?city=hyderabad")).items[0]!.name).toBe("Lens & Light");
    const bad = await send(browseRoute, "/api/shared-vendors?category=nope", { userId: b.userId });
    expect((await errorOf(bad)).code).toBe("UNKNOWN_CATEGORY");
  });

  it("stops showing an entry to the wedding that reported it, and only to that wedding", async () => {
    const owner = await setup();
    await vendor(owner.userId, { sharedWithCommunity: true });
    const a = await setup();
    const b = await setup();
    const id = (await browse(a.userId)).items[0]!.id;
    expect((await report(a.userId, id)).status).toBe(204);
    expect((await browse(a.userId, "")).items).toHaveLength(0);
    expect((await browse(b.userId, "")).items).toHaveLength(1);
    const text = JSON.stringify(await browse(b.userId, ""));
    expect(text).not.toContain(String(a.weddingId));
  });

  it("names this wedding's own copy, and only for entries it has", async () => {
    const owner = await setup();
    await vendor(owner.userId, { sharedWithCommunity: true });
    const b = await setup();
    const before = (await browse(b.userId)).items[0]!;
    expect(before).not.toHaveProperty("myVendorId");
    const copy = (await (await addEntry(b.userId, before.id)).json()).vendor as VendorItem;
    expect((await browse(b.userId)).items[0]).toMatchObject({
      inMyList: true,
      myVendorId: copy.id,
    });
    const ownView = (await browse(owner.userId)).items[0]!;
    expect(ownView.inMyList).toBe(true);
    expect(ownView.myVendorId).not.toBe(copy.id);
    const c = await setup();
    expect((await browse(c.userId)).items[0]).not.toHaveProperty("myVendorId");
  });

  it("picks the city most of the wedding's vendors are in", async () => {
    const s = await setup();
    expect(await topVendorCity(String(s.weddingId))).toBeUndefined();
    await vendor(s.userId, { city: "Vijayawada" });
    await vendor(s.userId, { name: "B", city: "Hyderabad" });
    await vendor(s.userId, { name: "C", city: "vijayawada" });
    expect(await topVendorCity(String(s.weddingId))).toBe("Vijayawada");
  });

  it("ignores a report from the wedding that published or shares the entry", async () => {
    const a = await setup();
    const b = await setup();
    await vendor(a.userId, { sharedWithCommunity: true });
    await vendor(b.userId, { sharedWithCommunity: true });
    const id = String((await SharedVendor.findOne().lean())!._id);
    expect((await report(a.userId, id)).status).toBe(204);
    expect((await report(b.userId, id)).status).toBe(204);
    expect((await SharedVendor.findById(id).lean())!.reportedByWeddingIds ?? []).toHaveLength(0);
    const c = await setup();
    await report(c.userId, id);
    expect((await SharedVendor.findById(id).lean())!.reportedByWeddingIds).toHaveLength(1);
  });

  it("does not link a different business that only shares a phone number", async () => {
    const a = await setup();
    const b = await setup();
    await vendor(a.userId, { name: "Venue Z", category: "venue", sharedWithCommunity: true });
    const other = await vendor(b.userId, {
      name: "Caterer Y",
      category: "catering",
      sharedWithCommunity: true,
    });
    expect(await SharedVendor.countDocuments()).toBe(2);
    expect(other.sharedVendorId).not.toBe(
      String((await SharedVendor.findOne({ name: "Venue Z" }).lean())!._id),
    );
  });

  it("tells the delete dialog whether another couple shares the same business", async () => {
    const a = await setup();
    const b = await setup();
    const alone = await vendor(a.userId, { sharedWithCommunity: true });
    expect((await get(a.userId, alone.id)).otherCouplesShare).toBe(false);
    const theirs = await vendor(b.userId, { sharedWithCommunity: true });
    expect((await get(a.userId, alone.id)).otherCouplesShare).toBe(true);
    expect((await get(b.userId, theirs.id)).otherCouplesShare).toBe(true);
    // A copy that is not shared, and a vendor that is not shared, carry no flag at all.
    const c = await setup();
    const copy = (await (await addEntry(c.userId, alone.sharedVendorId!)).json())
      .vendor as VendorItem;
    expect(copy).not.toHaveProperty("otherCouplesShare");
    const plain = await vendor(a.userId, { name: "Plain", phone: undefined });
    expect(plain).not.toHaveProperty("otherCouplesShare");
    // The list carries it too, and it never names anyone.
    const text = JSON.stringify(
      await (await send(listRoute, "/api/vendors", { userId: a.userId })).json(),
    );
    expect(text).not.toContain(String(b.weddingId));
    // After the other couple stops sharing, it is false again.
    await patch(b.userId, theirs.id, { sharedWithCommunity: false });
    expect((await get(a.userId, alone.id)).otherCouplesShare).toBe(false);
  });

  it("gives each linked expense its event and note", async () => {
    const s = await setup();
    const haldi = await s.event("Haldi");
    const v = await vendor(s.userId);
    await addExpense(s.userId, { vendorId: v.id, eventId: haldi, note: "Advance booking" });
    await addExpense(s.userId, { vendorId: v.id, date: "2027-01-05" });
    const one = await get(s.userId, v.id);
    const withEvent = one.expenses.find((e) => e.eventName);
    expect(withEvent).toMatchObject({ eventName: "Haldi", note: "Advance booking" });
    const plain = one.expenses.find((e) => !e.eventName)!;
    expect(plain).not.toHaveProperty("note");
  });

  it("answers 404 for an entry that does not exist", async () => {
    const s = await setup();
    const ghost = String(new Types.ObjectId());
    expect((await addEntry(s.userId, ghost)).status).toBe(404);
    expect((await report(s.userId, ghost)).status).toBe(404);
  });

  it("pages the browse list, most used first", async () => {
    const s = await setup();
    await SharedVendor.insertMany(
      [3, 1, 2].map((n) => ({
        name: `Studio ${n}`,
        category: "photography",
        city: "Hyderabad",
        phone: `+91 90000 0000${n}`,
        matchKey: `studio ${n}|hyderabad`,
        addedByWeddingId: new Types.ObjectId(),
        useCount: n,
      })),
    );
    const first = await browse(s.userId, "?category=photography&city=hyderabad&limit=2");
    expect(first.items.map((e) => e.name)).toEqual(["Studio 3", "Studio 2"]);
    const second = await browse(
      s.userId,
      `?category=photography&city=Hyderabad&limit=2&cursor=${encodeURIComponent(first.nextCursor!)}`,
    );
    expect(second.items.map((e) => e.name)).toEqual(["Studio 1"]);
    expect(second.nextCursor).toBeUndefined();
  });

  it("removes the wedding's vendors and directory entries when it is deleted", async () => {
    const a = await setup();
    const b = await setup();
    await vendor(a.userId, { sharedWithCommunity: true });
    await vendor(a.userId, { name: "Other", phone: "9000000001", sharedWithCommunity: true });
    const shared = await vendor(b.userId, { sharedWithCommunity: true });
    const unique = (await SharedVendor.findOne({ name: "Other" }).lean())!;
    const res = await send(deleteWeddingRoute, "/api/wedding", {
      method: "DELETE",
      userId: a.userId,
      body: { confirmSlug: (await Wedding.findById(a.weddingId).lean())!.slug },
    });
    expect(
      res.status,
      JSON.stringify(
        await res
          .clone()
          .json()
          .catch(() => null),
      ),
    ).toBe(204);
    expect(await Vendor.countDocuments({ weddingId: a.weddingId })).toBe(0);
    expect(await SharedVendor.findById(unique._id)).toBeNull();
    // The other wedding still shares its business, and it is still listed.
    const left = (await SharedVendor.find().lean()).map((e) => String(e._id));
    expect(left).toEqual([shared.sharedVendorId]);
  });
});

describe("rate limits", () => {
  const fill = (key: string, n: number) =>
    RateLimit.insertMany(
      Array.from({ length: n }, () => ({ key, expiresAt: new Date(Date.now() + 3_600_000) })),
    );

  it("limits sharing, adding and reporting per member", async () => {
    const s = await setup();
    const v = await vendor(s.userId);
    await fill(`vendor-share:${s.userId}`, 20);
    const shared = await share(s.userId, v.id);
    expect(shared.status).toBe(429);
    expect(shared.headers.get("Retry-After")).toBeTruthy();

    const entry = await SharedVendor.create({
      name: "X",
      category: "venue",
      city: "Chennai",
      phone: "+91 90000 99999",
      matchKey: "x|chennai",
      addedByWeddingId: new Types.ObjectId(),
    });
    await fill(`vendor-add:${s.userId}`, 60);
    expect((await addEntry(s.userId, String(entry._id))).status).toBe(429);
    await fill(`vendor-report:${s.userId}`, 10);
    expect((await report(s.userId, String(entry._id))).status).toBe(429);
    // Another member is not affected.
    const other = await setup();
    expect((await addEntry(other.userId, String(entry._id))).status).toBe(201);
  });
});

describe("seed data", () => {
  it("passes the real vendor and directory rules", () => {
    expect(SAMPLE_VENDORS.length).toBeGreaterThanOrEqual(10);
    expect(DIRECTORY_ENTRIES.length).toBeGreaterThanOrEqual(10);
    for (const v of SAMPLE_VENDORS) {
      const { quoteRupees, ...rest } = v;
      delete (rest as Record<string, unknown>).events;
      delete (rest as Record<string, unknown>).share;
      const parsed = createVendorSchema.safeParse({
        ...rest,
        ...(quoteRupees ? { quotePaise: quoteRupees * 100 } : {}),
      });
      expect(parsed.success, v.name).toBe(true);
      if (parsed.success) expect(parsed.data.phone, v.name).toBe(v.phone);
    }
    for (const e of DIRECTORY_ENTRIES) {
      const rest: Record<string, unknown> = { ...e };
      delete rest.useCount;
      const parsed = createVendorSchema.safeParse(rest);
      expect(parsed.success, e.name).toBe(true);
      if (parsed.success) expect(parsed.data.city).toBe(e.city);
    }
    expect(new Set(DIRECTORY_ENTRIES.map((e) => e.city))).toEqual(
      new Set(["Hyderabad", "Vijayawada", "Bengaluru", "Chennai"]),
    );
  });
});
