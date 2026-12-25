import "server-only";
import { connectDb, inTransaction, isDuplicateKey } from "@/lib/db";
import { appUrl } from "@/lib/env";
import { ApiError } from "@/lib/errors";
import { toObjectId } from "@/lib/ids";
import { attachFile, deleteReleasedFile, releaseFile } from "@/modules/files/service";
import { Event } from "@/modules/events/model";
import { Wedding } from "@/modules/weddings/model";
import { THEMES, toTheme } from "@/modules/weddings/schema";
import { assertSlugUsable } from "@/modules/weddings/service";
import {
  type CoverFit,
  COVER_DEFAULTS,
  DEFAULT_FIT,
  framingFields,
  storedFit,
  storedFraming,
} from "./cover";
import type { CoverFramingInput, UpdateWebsiteInput } from "./schema";
import { LANGUAGE_CODES, type LanguageCode, storedLanguage } from "./languages";
import { type Symbol_, storedSymbol } from "./symbols";
import { embedUrlFor } from "./youtube";

// The website settings of one wedding. Every function takes weddingId first and filters by it.
// The settings live on the wedding and on its events; nothing here has a record of its own.

export type LiveLinkView = {
  eventId: string;
  youtubeLink: string | null;
  embedUrl: string | null;
};

export type WebsiteView = {
  slug: string;
  path: string;
  url: string;
  theme: string;
  themes: readonly string[];
  published: boolean;
  galleryEnabled: boolean;
  coverFileId: string | null;
  coverFocusX: number;
  coverFocusY: number;
  coverZoom: number;
  coverFit: CoverFit;
  blessingLine: string;
  hostsLine: string;
  secondaryLanguage: LanguageCode | null;
  secondaryNames: string;
  symbol: Symbol_ | null;
  showCountdown: boolean;
  liveLinks: (LiveLinkView & { name: string; date: string; time: string })[];
};

const COVER_MESSAGE = "Choose a photo you have just uploaded.";
const COVER_FRAMING_MESSAGE = "That isn’t your current cover photo. Reload the page and try again.";

export async function getWebsite(weddingId: string): Promise<WebsiteView> {
  await connectDb();
  const wid = toObjectId(weddingId);
  const [wedding, events] = await Promise.all([
    Wedding.findById(wid)
      .select(
        "slug theme websitePublished galleryEnabled coverFileId coverFocusX coverFocusY coverZoom coverFit blessingLine hostsLine secondaryLanguage secondaryNames symbol showCountdown",
      )
      .lean(),
    Event.find({ weddingId: wid })
      .select("name date time youtubeLink")
      .sort({ date: 1, time: 1, _id: 1 })
      .lean(),
  ]);
  if (!wedding) throw new ApiError("NOT_FOUND");
  const path = `/w/${wedding.slug}`;
  return {
    slug: wedding.slug,
    path,
    url: `${appUrl().replace(/\/$/, "")}${path}`,
    theme: toTheme(wedding.theme),
    themes: THEMES,
    published: wedding.websitePublished,
    galleryEnabled: wedding.galleryEnabled,
    coverFileId: wedding.coverFileId ? String(wedding.coverFileId) : null,
    ...framingFields(storedFraming(wedding)),
    coverFit: storedFit(wedding.coverFit),
    blessingLine: wedding.blessingLine ?? "",
    hostsLine: wedding.hostsLine ?? "",
    secondaryLanguage: storedLanguage(wedding.secondaryLanguage),
    secondaryNames: wedding.secondaryNames ?? "",
    symbol: storedSymbol(wedding.symbol),
    showCountdown: wedding.showCountdown ?? true,
    liveLinks: events.map((e) => ({
      eventId: String(e._id),
      name: e.name,
      date: e.date,
      time: e.time,
      youtubeLink: e.youtubeLink ?? null,
      embedUrl: embedUrlFor(e.youtubeLink) ?? null,
    })),
  };
}

const NAMES_NEED_LANGUAGE = "Choose a language first.";
const namesNeedLanguage = () =>
  new ApiError("VALIDATION_FAILED", NAMES_NEED_LANGUAGE, {
    fields: { secondaryNames: NAMES_NEED_LANGUAGE },
  });

/** Empty texts and null choices are removed from the record, never stored as empty values. */
function changes(input: UpdateWebsiteInput) {
  const $set: Record<string, unknown> = {};
  const $unset: Record<string, 1> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value === "" || value === null) $unset[key] = 1;
    else $set[key] = value;
  }
  // Clearing the language clears the names with it.
  if ("secondaryLanguage" in $unset && !("secondaryNames" in $set)) $unset.secondaryNames = 1;
  return { $set, $unset };
}

export async function updateWebsite(
  weddingId: string,
  input: UpdateWebsiteInput,
): Promise<WebsiteView> {
  await connectDb();
  const wid = toObjectId(weddingId);
  const { $set, $unset } = changes(input);
  if ($set.secondaryNames && "secondaryLanguage" in $unset) throw namesNeedLanguage();
  // A different language makes the stored names wrong (wrong font, lang and direction), so they go
  // unless this request brings new ones.
  if ($set.secondaryLanguage && !("secondaryNames" in $set)) {
    const stored = await Wedding.findById(wid).select("secondaryLanguage").lean();
    if (!stored) throw new ApiError("NOT_FOUND");
    if (storedLanguage(stored.secondaryLanguage) !== $set.secondaryLanguage) {
      $unset.secondaryNames = 1;
    }
  }
  // Names are only kept with a language. The check is part of the write itself, so a request that
  // clears the language at the same moment can't leave names behind.
  const names = Boolean($set.secondaryNames) && !("secondaryLanguage" in $set);
  const filter = names
    ? { _id: wid, secondaryLanguage: { $in: [...LANGUAGE_CODES] } }
    : { _id: wid };
  const update: Record<string, unknown> = {};
  if (Object.keys($set).length) update.$set = $set;
  if (Object.keys($unset).length) update.$unset = $unset;
  const found = await Wedding.updateOne(filter, update);
  if (!found.matchedCount) {
    if (names && (await Wedding.exists({ _id: wid }))) throw namesNeedLanguage();
    throw new ApiError("NOT_FOUND");
  }
  return getWebsite(weddingId);
}

/** Admins only (the route checks). Effective at once; the old address is not kept. */
export async function changeSlug(weddingId: string, slug: string): Promise<WebsiteView> {
  await connectDb();
  assertSlugUsable(slug);
  try {
    const found = await Wedding.updateOne({ _id: toObjectId(weddingId) }, { $set: { slug } });
    if (!found.matchedCount) throw new ApiError("NOT_FOUND");
  } catch (err) {
    // The unique index decides, so two requests for one address can't both win.
    if (isDuplicateKey(err)) {
      throw new ApiError("SLUG_TAKEN", "That address is already used by another wedding.");
    }
    throw err;
  }
  return getWebsite(weddingId);
}

/** Admins only (the route checks). */
export async function setPublished(weddingId: string, published: boolean): Promise<WebsiteView> {
  await connectDb();
  const found = await Wedding.updateOne(
    { _id: toObjectId(weddingId) },
    { $set: { websitePublished: published } },
  );
  if (!found.matchedCount) throw new ApiError("NOT_FOUND");
  return getWebsite(weddingId);
}

/**
 * Makes an uploaded, confirmed file the cover photo. The file is claimed and the wedding changed
 * in one transaction, and the file it replaces is marked for deletion in the same transaction, so
 * either all of it happens or none. The old object is deleted after the commit; if storage fails
 * the cleanup finishes it.
 */
export async function setCover(weddingId: string, fileId: string): Promise<WebsiteView> {
  await connectDb();
  const wid = toObjectId(weddingId);
  const fid = toObjectId(fileId);
  let replaced: typeof fid | undefined;
  await inTransaction(async (session) => {
    replaced = undefined;
    const wedding = await Wedding.findById(wid).select("coverFileId").session(session).lean();
    if (!wedding) throw new ApiError("NOT_FOUND");
    // The same photo again: nothing to do (it is already attached).
    if (wedding.coverFileId && String(wedding.coverFileId) === String(fid)) return;
    // The same answer whatever is wrong with the file: missing, another wedding's, not a cover,
    // not finished, being deleted or already used.
    if (!(await attachFile(wid, fid, "cover", session))) {
      throw new ApiError("VALIDATION_FAILED", COVER_MESSAGE, {
        fields: { fileId: COVER_MESSAGE },
      });
    }
    // A new photo starts with the default framing: the old settings were chosen for another photo.
    await Wedding.updateOne(
      { _id: wid },
      {
        $set: {
          coverFileId: fid,
          coverFocusX: COVER_DEFAULTS.focusX,
          coverFocusY: COVER_DEFAULTS.focusY,
          coverZoom: COVER_DEFAULTS.zoom,
          coverFit: DEFAULT_FIT,
        },
      },
      { session },
    );
    if (wedding.coverFileId) {
      replaced = wedding.coverFileId as typeof fid;
      await releaseFile(wid, replaced, session);
    }
  });
  if (replaced) await deleteReleasedFile(wid, replaced);
  return getWebsite(weddingId);
}

/**
 * Saves how the cover is framed. `fileId` must be the current cover, so settings made for a photo
 * that was replaced in the meantime are never applied to the new one. The photo is not touched.
 */
export async function setCoverFraming(
  weddingId: string,
  input: CoverFramingInput,
): Promise<WebsiteView> {
  await connectDb();
  const { fileId, coverFocusX, coverFocusY, coverZoom, coverFit } = input;
  const found = await Wedding.updateOne(
    { _id: toObjectId(weddingId), coverFileId: toObjectId(fileId) },
    { $set: { coverFocusX, coverFocusY, coverZoom, ...(coverFit && { coverFit }) } },
  );
  if (!found.matchedCount) {
    throw new ApiError("VALIDATION_FAILED", COVER_FRAMING_MESSAGE, {
      fields: { fileId: COVER_FRAMING_MESSAGE },
    });
  }
  return getWebsite(weddingId);
}

/** Removes the cover photo and its file. Fine when there is none. */
export async function removeCover(weddingId: string): Promise<WebsiteView> {
  await connectDb();
  const wid = toObjectId(weddingId);
  let replaced: ReturnType<typeof toObjectId> | undefined;
  await inTransaction(async (session) => {
    replaced = undefined;
    const wedding = await Wedding.findById(wid).select("coverFileId").session(session).lean();
    if (!wedding) throw new ApiError("NOT_FOUND");
    if (!wedding.coverFileId) return;
    replaced = wedding.coverFileId as ReturnType<typeof toObjectId>;
    await Wedding.updateOne(
      { _id: wid },
      { $unset: { coverFileId: 1, coverFocusX: 1, coverFocusY: 1, coverZoom: 1, coverFit: 1 } },
      { session },
    );
    await releaseFile(wid, replaced, session);
  });
  if (replaced) await deleteReleasedFile(wid, replaced);
  return getWebsite(weddingId);
}

/** Sets (a normalised link) or clears (null) one event's YouTube link. */
export async function setLiveLink(
  weddingId: string,
  eventId: string,
  youtubeLink: string | null,
): Promise<LiveLinkView> {
  await connectDb();
  const event = await Event.findOneAndUpdate(
    { _id: toObjectId(eventId), weddingId: toObjectId(weddingId) },
    youtubeLink ? { $set: { youtubeLink } } : { $unset: { youtubeLink: 1 } },
    { returnDocument: "after" },
  )
    .select("youtubeLink")
    .lean();
  if (!event) throw new ApiError("NOT_FOUND");
  return {
    eventId,
    youtubeLink: event.youtubeLink ?? null,
    embedUrl: embedUrlFor(event.youtubeLink) ?? null,
  };
}
