import { readFileSync } from "node:fs";
import mongoose, { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as previewRoute } from "@/app/api/wedding/website/preview/route";
import robots from "@/app/robots";
import WeddingWebsitePage, { generateMetadata } from "@/app/w/[slug]/page";
import { appUrl } from "@/lib/env";
import { RateLimit } from "@/lib/rate-limit";
import { signSession } from "@/lib/session";
import { Event } from "@/modules/events/model";
import { Guest } from "@/modules/guests/model";
import { Wedding } from "@/modules/weddings/model";
import { siteMetadata } from "@/modules/website/metadata";
import { loadSitePage } from "@/modules/website/page-data";
import { shownTheme, THEME_LIST } from "@/modules/website/themes";
import nextConfig from "../../next.config";
import { createMember, createUser, emptyDb, request, resetDb } from "../helpers";

// The public page's server side against the in-memory database: who sees what, the link preview
// tags, and the preview endpoint. Storage, fonts and Next's request objects are stand-ins.

vi.mock("@/lib/storage", () => ({
  createDownloadUrl: async (key: string) => `https://storage.test/get/${key}?signature=secret`,
  getObjectBytes: async () => null,
  storageConfigured: () => true,
  deleteObject: async () => {},
  deletePrefix: async () => 0,
}));
vi.mock("@/components/site/fonts", () => ({
  cormorant: { variable: "font-cormorant-test" },
  newsreader: { variable: "font-newsreader-test" },
  playfair: { variable: "font-playfair-test" },
  greatVibes: { variable: "font-great-vibes-test" },
}));
vi.mock("@/components/site/scriptFonts", () => ({
  SCRIPT_FONTS: new Proxy(
    {},
    { get: (_, key) => ({ variable: `font-script-${String(key)}-test` }) },
  ),
}));
const visitor = vi.hoisted(() => ({ cookie: undefined as string | undefined }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    get: () => (visitor.cookie ? { value: visitor.cookie } : undefined),
  }),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND_PAGE");
  },
  redirect: () => {
    throw new Error("REDIRECT");
  },
}));

beforeAll(resetDb);
beforeEach(async () => {
  await emptyDb();
  visitor.cookie = undefined;
});
afterAll(() => mongoose.disconnect());

async function wedding(published: boolean, role: "admin" | "manager" = "admin") {
  const m = await createMember(role);
  await Wedding.updateOne({ _id: m.weddingId }, { $set: { websitePublished: published } });
  await Event.create({
    weddingId: m.weddingId,
    name: "Muhurtham",
    type: "Wedding ceremony",
    date: "2027-02-14",
    time: "09:30",
    venueName: "Rose Hall",
    notes: "PRIVATE NOTE",
  });
  await Guest.create({
    weddingId: m.weddingId,
    name: "Secret Guest",
    email: "secret@example.com",
    inviteTokenHash: new Types.ObjectId().toHexString(),
    inviteTokenEnc: "test",
  });
  const slug = (await Wedding.findById(m.weddingId))!.slug;
  return { userId: String(m.user._id), weddingId: m.weddingId as Types.ObjectId, slug };
}

const props = (slug: string, query: Record<string, string> = {}) =>
  ({
    params: Promise.resolve({ slug }),
    searchParams: Promise.resolve(query),
  }) as unknown as PageProps<"/w/[slug]">;

const signedIn = async (userId: string) => {
  visitor.cookie = await signSession(userId);
};

describe("who sees the site", () => {
  it("shows a published site to anyone", async () => {
    const w = await wedding(true);
    expect((await loadSitePage(w.slug, null, "unknown")).status).toBe("public");
    await expect(WeddingWebsitePage(props(w.slug))).resolves.toBeTruthy();
  });

  it("answers an unknown and an unpublished address the same way", async () => {
    const w = await wedding(false);
    for (const slug of [w.slug, "nobody-weds-noone", "Not A Slug"]) {
      expect(await loadSitePage(slug, null, "unknown"), slug).toEqual({ status: "unavailable" });
      await expect(WeddingWebsitePage(props(slug))).rejects.toThrow("NOT_FOUND_PAGE");
    }
    expect(await generateMetadata(props(w.slug))).toEqual(
      await generateMetadata(props("nobody-weds-noone")),
    );
  });

  it.each(["admin", "manager"] as const)("lets the wedding's %s preview it", async (role) => {
    const w = await wedding(false, role);
    await signedIn(w.userId);
    const page = await loadSitePage(w.slug, w.userId, "unknown");
    expect(page.status).toBe("preview");
    await expect(WeddingWebsitePage(props(w.slug, { preview: "1" }))).resolves.toBeTruthy();
    // Without asking for the preview, a member sees what guests see.
    await expect(WeddingWebsitePage(props(w.slug))).rejects.toThrow("NOT_FOUND_PAGE");
  });

  it("shows nothing to another wedding's member, a user without one, or a stranger", async () => {
    const w = await wedding(false);
    const other = await wedding(true);
    const lone = await createUser("Lone", "lone@example.com");
    for (const userId of [other.userId, String(lone._id), null]) {
      expect((await loadSitePage(w.slug, userId, "unknown")).status).toBe("unavailable");
    }
    await signedIn(other.userId);
    await expect(WeddingWebsitePage(props(w.slug, { preview: "1" }))).rejects.toThrow(
      "NOT_FOUND_PAGE",
    );
    visitor.cookie = "not-a-session";
    await expect(WeddingWebsitePage(props(w.slug, { preview: "1" }))).rejects.toThrow(
      "NOT_FOUND_PAGE",
    );
  });

  it("asks a very busy address to wait", async () => {
    const w = await wedding(true);
    await RateLimit.deleteMany({});
    for (let i = 0; i < 120; i++) await loadSitePage(w.slug, null, "10.1.1.1");
    expect(await loadSitePage(w.slug, null, "10.1.1.1")).toEqual({ status: "limited" });
  });
});

describe("the preview endpoint", () => {
  const call = async (userId?: string) =>
    previewRoute(
      (await request("/api/wedding/website/preview", { userId })) as never,
      { params: Promise.resolve({}) } as never,
    );

  it("needs a login and a wedding", async () => {
    expect((await call()).status).toBe(401);
    const lone = await createUser("Lone", "lone@example.com");
    expect((await call(String(lone._id))).status).toBe(403);
  });

  it.each(["admin", "manager"] as const)(
    "gives the %s their own site, unpublished, uncached and with nothing private",
    async (role) => {
      await wedding(true);
      const w = await wedding(false, role);
      const res = await call(w.userId);
      expect(res.status).toBe(200);
      expect(res.headers.get("Cache-Control")).toBe("private, no-store");
      expect(res.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
      const body = await res.json();
      expect(Object.keys(body).sort()).toEqual(["events", "wedding"]);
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
      expect(Object.keys(body.events[0]).sort()).toEqual(
        ["date", "isLiveNow", "name", "time", "type", "venueName"].sort(),
      );
      expect(JSON.stringify(body)).not.toMatch(/PRIVATE|Secret|secret@|weddingId|_id/);
    },
  );
});

describe("link preview and search engines", () => {
  it("tags a published site with its names, date and an absolute image address", async () => {
    const w = await wedding(true);
    const meta = await generateMetadata(props(w.slug));
    expect(meta.title).toEqual({ absolute: "Priya & Ravi" });
    expect(meta.description).toContain("14 February 2027");
    expect(meta.robots).toEqual({ index: false, follow: false });
    const image = (meta.openGraph!.images as { url: string }[])[0]!.url;
    expect(image).toBe("/og/wedding/kalyanam");
    // The root layout's metadataBase is APP_URL, which makes these absolute.
    expect(new URL(image, appUrl()).href).toBe(`${appUrl()}/og/wedding/kalyanam`);
    expect(meta.openGraph).toMatchObject({ title: "Priya & Ravi", url: `/w/${w.slug}` });
    expect(meta.twitter).toMatchObject({ card: "summary_large_image", title: "Priya & Ravi" });
    expect(readFileSync("app/layout.tsx", "utf8")).toContain("metadataBase: new URL(appUrl())");
  });

  it("uses the cover route when there is a cover, and never a signed link", async () => {
    const site = {
      wedding: {
        brideName: "Priya",
        groomName: "Ravi",
        weddingDate: "2027-02-14",
        theme: "studio",
        galleryEnabled: false,
        coverUrl: "/api/public/w/p/cover?v=abc",
        coverFocusX: 50,
        coverFocusY: 35,
        coverZoom: 1,
        coverFit: "fill" as const,
        blessingLine: "",
        hostsLine: "",
        secondaryLanguage: null,
        secondaryNames: "",
        symbol: null,
        showCountdown: true,
      },
      events: [],
    };
    const shared = siteMetadata("p", { status: "public", site });
    expect((shared.openGraph!.images as { url: string }[])[0]!.url).toBe(site.wedding.coverUrl);
    const preview = siteMetadata("p", {
      status: "preview",
      site: {
        ...site,
        wedding: { ...site.wedding, coverUrl: "https://storage.test/k?signature=secret" },
      },
    });
    expect(JSON.stringify(preview)).not.toContain("signature");
  });

  it("keeps the noindex header on /w/ and asks crawlers to stay out", async () => {
    const rules = await nextConfig.headers!();
    const site = rules.find((r) => r.source === "/w/:path*")!;
    expect(site.headers).toContainEqual({ key: "X-Robots-Tag", value: "noindex, nofollow" });
    expect(robots().rules).toMatchObject({
      disallow: expect.arrayContaining(["/w/", "/i/", "/u/"]),
    });
  });
});

describe("themes", () => {
  it("can be tried with ?theme= in development only", () => {
    expect(shownTheme("kalyanam", "jasmine", false)).toBe("jasmine");
    expect(shownTheme("kalyanam", "jasmine", true)).toBe("kalyanam");
    expect(() => shownTheme("kalyanam", "nope", false)).toThrow(/Unknown theme/);
    expect(shownTheme("kalyanam", "nope", true)).toBe("kalyanam");
    expect(shownTheme("classic", undefined, false)).toBe("kalyanam");
  });

  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
    return (hi + 0.05) / (lo + 0.05);
  };

  it.each(THEME_LIST)("has text colours that pass AA in $id", ({ look }) => {
    const { page, soft, text, muted, accentText } = look.palette;
    for (const colour of [text, muted, accentText]) {
      for (const background of [page, soft, "#FFFFFF"]) {
        expect(contrast(colour, background), `${colour} on ${background}`).toBeGreaterThanOrEqual(
          4.5,
        );
      }
    }
    // The player button and the Live now badge: page colour on the text colour.
    expect(contrast(page, text)).toBeGreaterThanOrEqual(4.5);
  });

  it("animates and scrolls smoothly only without a reduced-motion preference", () => {
    const css = readFileSync("app/globals.css", "utf8").replace(/\r\n/g, "\n");
    const start = css.indexOf("@media (prefers-reduced-motion: no-preference)");
    const inside = css.slice(start, css.indexOf("@keyframes site-fade"));
    expect(start).toBeGreaterThan(-1);
    expect(inside).toContain("animation: site-fade");
    expect(inside).toContain("scroll-behavior: smooth");
    expect(css.slice(0, start)).not.toContain("site-fade");
  });
});
