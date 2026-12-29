import "server-only";
import { createHash } from "node:crypto";
import type { Types } from "mongoose";
import { connectDb } from "@/lib/db";
import { ApiError } from "@/lib/errors";
import { toObjectId } from "@/lib/ids";
import { createDownloadUrl, getObjectBytes } from "@/lib/storage";
import { Event } from "@/modules/events/model";
import { FileRecord } from "@/modules/files/model";
import { Wedding } from "@/modules/weddings/model";
import { slug as slugRule, toTheme } from "@/modules/weddings/schema";
import { type CoverFit, framingFields, storedFit, storedFraming } from "./cover";
import { type LanguageCode, storedLanguage } from "./languages";
import { isLiveNow } from "./live";
import { type Symbol_, storedSymbol } from "./symbols";
import { embedUrlFor } from "./youtube";

// What a visitor can see of a published website. Nothing here is read from a request except the
// address, and every field of the answer is named below: a new field on a wedding or an event
// never reaches the public by accident. No ids, keys, notes, guests, RSVPs, contacts, money,
// vendors or members, ever.

export type PublicEvent = {
  name: string;
  type: string;
  date: string;
  time: string;
  venueName: string;
  address?: string;
  dressCode?: string;
  mapLink?: string;
  youtubeEmbedUrl?: string;
  isLiveNow: boolean;
};

export type PublicWebsite = {
  wedding: {
    brideName: string;
    groomName: string;
    weddingDate: string;
    theme: string;
    galleryEnabled: boolean;
    coverUrl: string | null;
    /** How the cover is framed (always numbers; the defaults when never set). */
    coverFocusX: number;
    coverFocusY: number;
    coverZoom: number;
    /** `fill` or `fit` (the whole photo); `fill` when never set. */
    coverFit: CoverFit;
    /** Optional wording, public by design. Empty text means none; the symbol is null for the theme's own. */
    blessingLine: string;
    hostsLine: string;
    secondaryLanguage: LanguageCode | null;
    secondaryNames: string;
    symbol: Symbol_ | null;
    showCountdown: boolean;
  };
  events: PublicEvent[];
};

/** One answer for "no such address" and "not published", so the two can't be told apart. */
export const notFoundError = () =>
  new ApiError("WEDDING_NOT_FOUND", "This wedding website isn't available.");

/** The published wedding for an address, or the not-found answer. Malformed addresses too. */
export async function publishedWedding(rawSlug: string) {
  const parsed = slugRule.safeParse(rawSlug);
  // Only the exact address counts: a different case or spacing is another cache key.
  if (!parsed.success || parsed.data !== rawSlug) throw notFoundError();
  await connectDb();
  const wedding = await Wedding.findOne({ slug: parsed.data, websitePublished: true })
    .select(SITE_FIELDS)
    .lean();
  if (!wedding) throw notFoundError();
  return wedding;
}

/** The cover record, only when it is a finished cover photo of this same wedding. */
async function coverRecord(wedding: { _id: Types.ObjectId; coverFileId?: Types.ObjectId | null }) {
  if (!wedding.coverFileId) return null;
  return FileRecord.findOne({
    _id: wedding.coverFileId,
    weddingId: wedding._id,
    purpose: "cover",
    status: "ready",
    deleteFailedAt: { $exists: false },
  })
    .select("objectKey contentType")
    .lean();
}

const httpsOnly = (link: string | null | undefined) =>
  link && /^https:\/\//i.test(link) ? link : undefined;

const SITE_FIELDS =
  "slug brideName groomName weddingDate theme galleryEnabled coverFileId coverFocusX coverFocusY coverZoom coverFit blessingLine hostsLine secondaryLanguage secondaryNames symbol showCountdown";

type SiteWedding = NonNullable<Awaited<ReturnType<typeof publishedWedding>>>;

/** The one mapping from stored records to what a visitor sees, for the public and preview reads. */
async function buildSite(
  wedding: SiteWedding,
  coverUrl: string | null,
  now: Date,
): Promise<PublicWebsite> {
  const events = await Event.find({ weddingId: wedding._id })
    .select("name type date time venueName address dressCode mapLink youtubeLink")
    .sort({ date: 1, time: 1, _id: 1 })
    .lean();
  return {
    wedding: {
      brideName: wedding.brideName,
      groomName: wedding.groomName,
      weddingDate: wedding.weddingDate,
      theme: toTheme(wedding.theme),
      galleryEnabled: wedding.galleryEnabled,
      coverUrl,
      ...framingFields(storedFraming(wedding)),
      coverFit: storedFit(wedding.coverFit),
      blessingLine: wedding.blessingLine ?? "",
      hostsLine: wedding.hostsLine ?? "",
      secondaryLanguage: storedLanguage(wedding.secondaryLanguage),
      secondaryNames: wedding.secondaryNames ?? "",
      symbol: storedSymbol(wedding.symbol),
      showCountdown: wedding.showCountdown ?? true,
    },
    events: events.map((e) => {
      const embed = embedUrlFor(e.youtubeLink);
      const mapLink = httpsOnly(e.mapLink);
      return {
        name: e.name,
        type: e.type,
        date: e.date,
        time: e.time,
        venueName: e.venueName,
        ...(e.address ? { address: e.address } : {}),
        ...(e.dressCode ? { dressCode: e.dressCode } : {}),
        ...(mapLink ? { mapLink } : {}),
        ...(embed ? { youtubeEmbedUrl: embed } : {}),
        isLiveNow: !!embed && isLiveNow(e.date, e.time, now),
      };
    }),
  };
}

export async function getPublicWebsite(
  rawSlug: string,
  now: Date = new Date(),
): Promise<PublicWebsite> {
  const wedding = await publishedWedding(rawSlug);
  const cover = await coverRecord(wedding);
  // The version in the address changes with the file, so a new photo gets past caches; it is a
  // hash, so the file's id never leaves the server.
  const version = cover
    ? createHash("sha256").update(String(wedding.coverFileId)).digest("hex").slice(0, 10)
    : undefined;
  return buildSite(
    wedding,
    version ? `/api/public/w/${wedding.slug}/cover?v=${version}` : null,
    now,
  );
}

/**
 * A member's own website, published or not. `weddingId` must come from the session. The same
 * shape as the public answer; the cover is a short-lived signed link, because the public cover
 * address answers only for a published site.
 */
export async function getPreviewWebsite(
  weddingId: string,
  now: Date = new Date(),
): Promise<PublicWebsite> {
  await connectDb();
  const wedding = await Wedding.findById(toObjectId(weddingId)).select(SITE_FIELDS).lean();
  if (!wedding) throw notFoundError();
  const cover = await coverRecord(wedding);
  return buildSite(wedding, cover ? await createDownloadUrl(cover.objectKey) : null, now);
}

/** The cover photo's bytes for a published website. No object key leaves this function. */
export async function getPublicCover(
  rawSlug: string,
): Promise<{ bytes: Uint8Array; contentType: string }> {
  const wedding = await publishedWedding(rawSlug);
  const cover = await coverRecord(wedding);
  if (!cover) throw notFoundError();
  const bytes = await getObjectBytes(cover.objectKey);
  if (!bytes) throw notFoundError();
  return { bytes, contentType: cover.contentType };
}
