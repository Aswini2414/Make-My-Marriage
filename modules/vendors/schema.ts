import { z } from "zod";
import { hasNoNullByte } from "@/lib/text";
import { hasNoControlChars, NO_CONTROL_CHARS } from "@/modules/auth/schema";
import { NOTES_CONTROL } from "@/modules/events/schema";
import { normalizePhone } from "@/modules/guests/phone";
import { amountPaise } from "@/modules/money/schema";

// Zod schemas and shared rules for the Vendors routes and (6B on) the Vendors pages. Field rules
// mirror "vendors" and "sharedVendors" in docs/database-design.md. No server-only imports: the
// browser uses this file.

export const VENDOR_CATEGORIES = [
  "photography",
  "videography",
  "decoration",
  "catering",
  "bridal_makeup",
  "mehendi_artist",
  "venue",
  "tent_house",
  "priest",
  "music_dj",
  "invitations_printing",
  "transport",
  "other",
] as const;
export type VendorCategory = (typeof VENDOR_CATEGORIES)[number];

export const VENDOR_CATEGORY_LABELS: Record<VendorCategory, string> = {
  photography: "Photography",
  videography: "Videography",
  decoration: "Decoration",
  catering: "Catering",
  bridal_makeup: "Bridal makeup",
  mehendi_artist: "Mehendi artist",
  venue: "Venue",
  tent_house: "Tent house",
  priest: "Priest (pandit)",
  music_dj: "Music and DJ",
  invitations_printing: "Invitations and printing",
  transport: "Transport",
  other: "Other",
};

export const VENDOR_STATUSES = ["shortlisted", "contacted", "booked", "rejected"] as const;
export type VendorStatus = (typeof VENDOR_STATUSES)[number];

export const VENDOR_STATUS_LABELS: Record<VendorStatus, string> = {
  shortlisted: "Shortlisted",
  contacted: "Contacted",
  booked: "Booked",
  rejected: "Rejected",
};

export const MAX_NAME = 120;
export const MAX_CITY = 60;
export const MAX_CONTACT = 80;
export const MAX_QUOTE_NOTE = 200;
export const MAX_NOTES = 1000;
export const MAX_LINK = 500;
/** A wedding keeps at most this many vendors, so the list (which is not paginated) stays small. */
export const MAX_VENDORS = 500;
export const MAX_EVENTS_PER_VENDOR = 100;

export const CATEGORY_MESSAGE = "Choose one of the listed categories.";
export const PHONE_MESSAGE = "Enter a phone number like +91 98480 12345.";
export const HTTPS_MESSAGE = "Enter a full web address starting with https://.";
export const MAPS_MESSAGE =
  "Enter a Google Maps link starting with https://, such as maps.google.com or maps.app.goo.gl.";

export const isVendorCategory = (value: string): value is VendorCategory =>
  (VENDOR_CATEGORIES as readonly string[]).includes(value);

/** "hyderabad" and "HYDERABAD" are one city; so are "navi mumbai" and "Navi Mumbai". */
export function titleCaseCity(city: string): string {
  return city
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase()
    .replace(/(^|[\s-])(\p{L})/gu, (_match, before: string, letter: string) => {
      return before + letter.toUpperCase();
    });
}

// ---- links ----

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

/**
 * The address as a URL when it is one a vendor link may be: `https`, no username or password, no
 * port, and a real host name (not `localhost`, an IP address or a name without a dot). Anything
 * else, including `javascript:`, `data:` and `http:`, is null.
 */
export function parseHttpsUrl(text: string): URL | null {
  if (text.length === 0 || text.length > MAX_LINK) return null;
  // Spaces and control characters: `new URL` would quietly drop some of them.
  if (/\s/.test(text) || !hasNoControlChars(text)) return null;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.startsWith("[") || IPV4.test(host)) return null;
  if (!host.includes(".") || host.endsWith(".") || host.endsWith(".local")) return null;
  return url;
}

/** Only the Google Maps addresses a "View on Google Maps" button can sensibly open. */
export function isGoogleMapsUrl(url: URL): boolean {
  const host = url.hostname.toLowerCase();
  const path = url.pathname;
  const under = (prefix: string) => path === prefix || path.startsWith(`${prefix}/`);
  if (host === "www.google.com" || host === "google.com") return under("/maps");
  if (host === "maps.google.com" || host === "maps.app.goo.gl") return true;
  if (host === "goo.gl") return under("/maps");
  return false;
}

/**
 * The link for "Search on Google Maps": the category's name and the city, URL-encoded. No Google
 * account, key or request is involved; the page just opens this address in a new tab.
 */
export function mapsSearchUrl(category: string, city: string): string {
  const label = isVendorCategory(category) ? VENDOR_CATEGORY_LABELS[category] : category;
  // Without a city the query is just the category, with no trailing space.
  const query = `${label.toLowerCase()} ${city.trim()}`.trim();
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

// ---- fields ----

const requiredLine = (message: string, max: number) =>
  z
    .string({ error: message })
    .trim()
    .min(1, message)
    .max(max, `Use at most ${max} characters.`)
    .refine(hasNoControlChars, NO_CONTROL_CHARS);

const line = (max: number) =>
  z
    .string({ error: "Enter text." })
    .trim()
    .max(max, `Use at most ${max} characters.`)
    .refine(hasNoControlChars, NO_CONTROL_CHARS);

// Notes may hold line breaks, so they only reject the other control characters.
const longNote = (max: number) =>
  z
    .string({ error: "Enter text." })
    .trim()
    .max(max, `Use at most ${max} characters.`)
    .refine((v) => !NOTES_CONTROL.test(v), NO_CONTROL_CHARS);

const link = (accepts: (url: URL) => boolean, message: string) =>
  z
    .string({ error: message })
    .trim()
    .transform((value, ctx) => {
      const url = parseHttpsUrl(value);
      if (!url || !accepts(url)) {
        ctx.addIssue({ code: "custom", message });
        return z.NEVER;
      }
      // What was checked is what is stored.
      return url.href;
    });

const mapsLink = link(isGoogleMapsUrl, MAPS_MESSAGE);
const websiteLink = link(() => true, HTTPS_MESSAGE);

const phone = z
  .string({ error: PHONE_MESSAGE })
  .trim()
  .max(30, "Use at most 30 characters.")
  .transform((value, ctx) => {
    const normalised = normalizePhone(value);
    if (normalised === null) {
      ctx.addIssue({ code: "custom", message: PHONE_MESSAGE });
      return z.NEVER;
    }
    return normalised;
  });

const email = z
  .string({ error: "Enter a valid email address." })
  .trim()
  .toLowerCase()
  .max(254, "Enter a valid email address.")
  .pipe(z.email("Enter a valid email address."));

const eventId = z.string().regex(/^[0-9a-f]{24}$/i, "Choose events from this wedding.");
// Whether they belong to this wedding is the service's check.
const eventIds = z
  .array(eventId, { error: "Choose events from this wedding." })
  .max(MAX_EVENTS_PER_VENDOR, `Choose at most ${MAX_EVENTS_PER_VENDOR} events.`)
  .transform((ids) => [...new Set(ids.map((id) => id.toLowerCase()))]);

const name = requiredLine("Enter the vendor's name.", MAX_NAME);
const city = requiredLine("Enter the city.", MAX_CITY).transform(titleCaseCity);
// Whether it is in the list is the service's check, which answers UNKNOWN_CATEGORY.
const category = z.string({ error: CATEGORY_MESSAGE }).trim().min(1, CATEGORY_MESSAGE).max(60);
const status = z.enum(VENDOR_STATUSES, { error: "Choose a status." });
const shared = z.boolean({ error: "Say whether to share it." });

// A form's empty optional field is "not set" when adding, and "clear it" when editing.
const emptyToUndefined = (v: unknown) =>
  v === null || (typeof v === "string" && v.trim() === "") ? undefined : v;
const emptyToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess(emptyToUndefined, schema.optional());
const clearable = <T extends z.ZodType>(schema: T) =>
  z.preprocess(emptyToNull, schema.nullable().optional());

const somethingToChange = "Send at least one field to change.";
const changesSomething = (v: object) => Object.values(v).some((x) => x !== undefined);

// ---- my vendors ----

export const createVendorSchema = z.object({
  name,
  category,
  city,
  contactPerson: optional(line(MAX_CONTACT)),
  phone: optional(phone),
  email: optional(email),
  mapsLink: optional(mapsLink),
  websiteLink: optional(websiteLink),
  status: z.preprocess(emptyToUndefined, status.optional()),
  quotePaise: optional(amountPaise),
  quoteNote: optional(line(MAX_QUOTE_NOTE)),
  notes: optional(longNote(MAX_NOTES)),
  eventIds: z.preprocess(emptyToUndefined, eventIds.optional()),
  sharedWithCommunity: z.preprocess(emptyToUndefined, shared.optional()),
});

export const updateVendorSchema = z
  .object({
    name: name.optional(),
    category: category.optional(),
    city: city.optional(),
    contactPerson: clearable(line(MAX_CONTACT)),
    phone: clearable(phone),
    email: clearable(email),
    mapsLink: clearable(mapsLink),
    websiteLink: clearable(websiteLink),
    status: status.optional(),
    quotePaise: clearable(amountPaise),
    quoteNote: clearable(line(MAX_QUOTE_NOTE)),
    notes: clearable(longNote(MAX_NOTES)),
    eventIds: eventIds.optional(),
    sharedWithCommunity: shared.optional(),
  })
  .refine(changesSomething, somethingToChange);

// The search text goes into a database pattern, which cannot hold a null byte.
const search = optional(
  z.string().trim().max(100, "Use at most 100 characters.").refine(hasNoNullByte, NO_CONTROL_CHARS),
);

/** The filters of the vendor list and the export alike. */
export const vendorFilters = z.object({
  q: search,
  category: optional(category),
  city: optional(requiredLine("Choose a city.", MAX_CITY).transform(titleCaseCity)),
  status: optional(status),
});

const paging = {
  limit: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(100).default(50)),
  cursor: optional(z.string().max(600)),
};

// ---- the shared directory ----

/** Category and city are optional: left out, the directory shows them all. */
export const browseSharedQuery = z.object({
  category: optional(category),
  city: optional(requiredLine("Choose a city.", MAX_CITY).transform(titleCaseCity)),
  q: search,
  ...paging,
});

export const sharedCitiesQuery = z.object({ category: optional(category) });

export const mapsSearchQuery = z.object({
  category,
  city: requiredLine("Enter the city.", MAX_CITY),
});

export type CreateVendorInput = z.infer<typeof createVendorSchema>;
export type UpdateVendorInput = z.infer<typeof updateVendorSchema>;
export type VendorFilters = z.infer<typeof vendorFilters>;
export type BrowseSharedQuery = z.infer<typeof browseSharedQuery>;
