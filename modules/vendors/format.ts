import { formatPaise } from "@/lib/money";
import { cleanSearchText } from "@/lib/text";
import { amountError, amountToPaise, paiseToInput } from "@/modules/money/format";
import {
  createVendorSchema,
  isVendorCategory,
  MAX_CITY,
  VENDOR_CATEGORY_LABELS,
  VENDOR_STATUS_LABELS,
  VENDOR_STATUSES,
  type VendorCategory,
  type VendorStatus,
  vendorFilters,
} from "./schema";
import type { VendorItem } from "./types";

// Helpers for the Vendors pages (My vendors list, add/edit panel, detail page). Browser-safe: no
// server-only imports, so the pages, their components and the tests share them. The rules mirror
// modules/vendors/schema.ts; the server still checks everything again.

/** Rows on a page of the list. The API sends every vendor; the pages are cut in the browser. */
export const PAGE_SIZE = 25;

// ---- the shared directory (Find vendors) ----

/** Directory cards per page, with "Load more". */
export const DIRECTORY_PAGE_SIZE = 12;

/**
 * The link, only if it really is https. The API already refuses anything else; this is a second
 * check, so a bad stored value can never become a `javascript:` or `http:` link on the page.
 */
export function safeHttps(link: string | undefined): string | undefined {
  if (!link) return undefined;
  try {
    return new URL(link).protocol === "https:" ? link : undefined;
  } catch {
    return undefined;
  }
}

/** A `tel:` address holding only digits and a leading plus, or nothing. */
export function telHref(phone: string | undefined): string | undefined {
  const digits = (phone ?? "").replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "");
  return /\d{3,}/.test(digits) ? `tel:${digits}` : undefined;
}

/** Instagram gets the camera icon; every other site the globe. */
export function linkKind(link: string): "instagram" | "website" {
  const host = new URL(link).hostname.toLowerCase();
  return host === "instagram.com" || host.endsWith(".instagram.com") ? "instagram" : "website";
}

export type DirectoryFilters = { category: string; city: string; q: string };

/** The browse request for these filters, 12 at a time. Empty filters are left out. */
export function directoryPath(f: DirectoryFilters, cursor?: string): string {
  const params = new URLSearchParams();
  if (f.category) params.set("category", f.category);
  if (f.city.trim()) params.set("city", f.city.trim());
  if (f.q.trim()) params.set("q", f.q.trim());
  params.set("limit", String(DIRECTORY_PAGE_SIZE));
  if (cursor) params.set("cursor", cursor);
  return `/api/shared-vendors?${params}`;
}

/**
 * The directory filters Find vendors last wrote to the address bar, or nothing when it wrote
 * none (the city is always written). Odd values are cleaned rather than refused.
 */
export function directoryFiltersFrom(params: URLSearchParams): DirectoryFilters | undefined {
  // Control characters are dropped: the API refuses them.
  const read = (k: string) => params.get(k)?.replace(/[\u0000-\u001f\u007f]/g, "");
  const city = read("city");
  if (city === undefined) return undefined;
  const category = read("category") ?? "";
  return {
    category: isVendorCategory(category) ? category : "",
    city: city.trim().slice(0, MAX_CITY),
    q: (read("q") ?? "").trim().slice(0, 100),
  };
}

/** "for Photography in Vijayawada": only the filters that are set. */
export function directoryScope(f: DirectoryFilters): string {
  const parts = [
    isVendorCategory(f.category) ? `for ${VENDOR_CATEGORY_LABELS[f.category]}` : "",
    f.city.trim() ? `in ${f.city.trim()}` : "",
    f.q.trim() ? `named “${f.q.trim()}”` : "",
  ];
  return parts.filter(Boolean).join(" ");
}

// ---- filters in the address bar ----

export type VendorFilterState = {
  /** Search text (the vendor's name). */
  q: string;
  status?: VendorStatus;
  category?: VendorCategory;
  city?: string;
  /** 1-based. */
  page: number;
};

export const NO_FILTERS: VendorFilterState = { q: "", page: 1 };

type Params = { get(name: string): string | null };

/** The page's filters from the address bar. Unknown or broken values are ignored. */
export function parseVendorFilters(params: Params): VendorFilterState {
  const status = params.get("status");
  const category = params.get("category");
  // Checked with the list's own rules, so a value the API would refuse (a control character, or
  // a city that title-casing made too long) is dropped here instead of failing the page.
  const cityParsed = vendorFilters.shape.city.safeParse(
    cleanSearchText(params.get("city") ?? "", MAX_CITY),
  );
  const city =
    cityParsed.success && (cityParsed.data?.length ?? 0) <= MAX_CITY ? cityParsed.data : undefined;
  const qParsed = vendorFilters.shape.q.safeParse(cleanSearchText(params.get("q") ?? "", 100));
  const page = Number(params.get("page"));
  return {
    q: qParsed.success ? (qParsed.data ?? "") : "",
    ...(status && (VENDOR_STATUSES as readonly string[]).includes(status)
      ? { status: status as VendorStatus }
      : {}),
    ...(category && isVendorCategory(category) ? { category } : {}),
    ...(city ? { city } : {}),
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  };
}

/** The address bar's query string for these filters (empty when none). */
export function vendorFiltersToQuery(filters: VendorFilterState): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.status) params.set("status", filters.status);
  if (filters.category) params.set("category", filters.category);
  if (filters.city) params.set("city", filters.city);
  if (filters.page > 1) params.set("page", String(filters.page));
  return params.toString();
}

/** The API's filter parameters (the list and the export alike). The API has no paging. */
export function filterParams(filters: VendorFilterState): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.status) params.set("status", filters.status);
  if (filters.category) params.set("category", filters.category);
  if (filters.city) params.set("city", filters.city);
  return params;
}

export function listPath(filters: VendorFilterState): string {
  const qs = filterParams(filters).toString();
  return `/api/vendors${qs ? `?${qs}` : ""}`;
}

export function exportPath(filters: VendorFilterState): string {
  const qs = filterParams(filters).toString();
  return `/api/vendors/export${qs ? `?${qs}` : ""}`;
}

export const hasActiveFilters = (f: VendorFilterState) =>
  !!(f.q || f.status || f.category || f.city);

export type FilterKey = "q" | "status" | "category" | "city";
export type FilterChip = { key: FilterKey; label: string };

/** One chip for each active filter, in the order the filters are shown. */
export function filterChips(f: VendorFilterState): FilterChip[] {
  const chips: FilterChip[] = [];
  if (f.q) chips.push({ key: "q", label: `Search: ${f.q}` });
  if (f.status) chips.push({ key: "status", label: `Status: ${VENDOR_STATUS_LABELS[f.status]}` });
  if (f.category) {
    chips.push({ key: "category", label: `Category: ${VENDOR_CATEGORY_LABELS[f.category]}` });
  }
  if (f.city) chips.push({ key: "city", label: `City: ${f.city}` });
  return chips;
}

/** The filters without one of them, back on page 1. */
export function clearFilter(f: VendorFilterState, key: FilterKey): VendorFilterState {
  const next: VendorFilterState = { ...f, page: 1 };
  if (key === "q") next.q = "";
  else delete next[key];
  return next;
}

// ---- pages of the list ----

/** The rows of one page, and the page that was really reached (one past the end is the last). */
export function pageOf<T>(items: T[], page: number, size = PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const reached = Math.min(Math.max(1, page), pages);
  return { rows: items.slice((reached - 1) * size, reached * size), page: reached, pages };
}

// ---- table cells ----

/** What a screen reader says for a row's menu: the vendor's name. */
export const rowName = (v: Pick<VendorItem, "name">) => v.name;

export const categoryLabel = (category: VendorCategory) => VENDOR_CATEGORY_LABELS[category];

/** "Rs" amount or null (the table shows a dash). */
export const rupeesOrNull = (paise?: number) => (paise ? formatPaise(paise) : null);

/** Paid so far, or null when nothing was paid (the table shows a dash). */
export const paidOrNull = (paise: number) => (paise > 0 ? formatPaise(paise) : null);

export const deleteLine = (v: Pick<VendorItem, "name">) =>
  `${v.name} will be removed. Expenses you recorded for them stay in Money.`;

export const SHARED_REMOVAL_LINE =
  "It will also be removed from the shared list for other couples.";

/** The extra delete line: only for a vendor this wedding shares, when no other couple does. */
export const sharedRemovalLine = (
  v: Pick<VendorItem, "sharedWithCommunity" | "otherCouplesShare">,
) => (v.sharedWithCommunity && v.otherCouplesShare === false ? SHARED_REMOVAL_LINE : undefined);

// ---- money on the detail page ----

export type MoneyState =
  | { kind: "none"; paidPaise: number }
  | { kind: "open"; quotePaise: number; paidPaise: number; leftPaise: number; percent: number }
  | { kind: "paidUp"; quotePaise: number; paidPaise: number; leftPaise: 0; percent: 100 }
  | { kind: "over"; quotePaise: number; paidPaise: number; overPaise: number };

/** Paid and left to pay, never negative. A bar is only drawn when there is a quote. */
export function moneyState(quotePaise: number | undefined, paidPaise: number): MoneyState {
  if (!quotePaise) return { kind: "none", paidPaise };
  if (paidPaise > quotePaise) {
    return { kind: "over", quotePaise, paidPaise, overPaise: paidPaise - quotePaise };
  }
  if (paidPaise === quotePaise) {
    return { kind: "paidUp", quotePaise, paidPaise, leftPaise: 0, percent: 100 };
  }
  const percent = paidPaise <= 0 ? 0 : Math.max(2, Math.round((paidPaise / quotePaise) * 100));
  return {
    kind: "open",
    quotePaise,
    paidPaise,
    leftPaise: quotePaise - paidPaise,
    percent: Math.min(percent, 99),
  };
}

// ---- the Add / Edit form ----

export type VendorFormValues = {
  name: string;
  category: string;
  city: string;
  contactPerson: string;
  phone: string;
  email: string;
  mapsLink: string;
  websiteLink: string;
  status: VendorStatus;
  /** What was typed in the rupee box, such as "2,40,000". */
  quote: string;
  quoteNote: string;
  notes: string;
  eventIds: string[];
  share: boolean;
};

export function emptyForm(): VendorFormValues {
  return {
    name: "",
    category: "",
    city: "",
    contactPerson: "",
    phone: "",
    email: "",
    mapsLink: "",
    websiteLink: "",
    status: "shortlisted",
    quote: "",
    quoteNote: "",
    notes: "",
    eventIds: [],
    share: false,
  };
}

export function formFromVendor(v: VendorItem): VendorFormValues {
  return {
    name: v.name,
    category: v.category,
    city: v.city,
    contactPerson: v.contactPerson ?? "",
    phone: v.phone ?? "",
    email: v.email ?? "",
    mapsLink: v.mapsLink ?? "",
    websiteLink: v.websiteLink ?? "",
    status: v.status,
    quote: v.quotePaise ? paiseToInput(v.quotePaise) : "",
    quoteNote: v.quoteNote ?? "",
    notes: v.notes ?? "",
    eventIds: v.eventIds,
    share: v.sharedWithCommunity,
  };
}

const SHARE_NEEDS_CONTACT = "Add a phone number or a Google Maps link before sharing.";

/**
 * The same checks the server runs, so errors show before sending. Returns `{ field: message }`,
 * empty when the form is fine. Fields are the form's own, except the shared box (`sharedWithCommunity`)
 * and the quote (`quote`; the server calls it `quotePaise`).
 */
export function validateVendorForm(values: VendorFormValues): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!values.category) errors.category = "Choose a category.";
  else if (!isVendorCategory(values.category)) {
    errors.category = "Choose one of the listed categories.";
  }
  if (values.quote.trim() !== "") {
    const quote = amountError(values.quote);
    if (quote) errors.quote = quote;
  }
  const parsed = createVendorSchema.safeParse({
    name: values.name,
    category: values.category || "other",
    city: values.city,
    contactPerson: values.contactPerson,
    phone: values.phone,
    email: values.email,
    mapsLink: values.mapsLink,
    websiteLink: values.websiteLink,
    status: values.status,
    quoteNote: values.quoteNote,
    notes: values.notes,
    eventIds: values.eventIds,
  });
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0] ?? "");
      if (field && field !== "category") errors[field] ??= issue.message;
    }
  }
  if (values.share && !values.phone.trim() && !values.mapsLink.trim()) {
    errors.sharedWithCommunity = SHARE_NEEDS_CONTACT;
  }
  return errors;
}

/**
 * The body to send. An empty optional field is left out when adding and sent as null when
 * editing, which clears it. Links are sent exactly as typed: nothing adds "https://" for anyone.
 */
export function toPayload(values: VendorFormValues, editing: boolean) {
  const optional = (text: string) => {
    const trimmed = text.trim();
    return trimmed || (editing ? null : undefined);
  };
  const quote = values.quote.trim() === "" ? undefined : amountToPaise(values.quote);
  return {
    name: values.name.trim(),
    category: values.category,
    city: values.city.trim(),
    contactPerson: optional(values.contactPerson),
    phone: optional(values.phone),
    email: optional(values.email),
    mapsLink: optional(values.mapsLink),
    websiteLink: optional(values.websiteLink),
    status: values.status,
    quotePaise: quote ?? (editing ? null : undefined),
    quoteNote: optional(values.quoteNote),
    notes: optional(values.notes),
    eventIds: values.eventIds,
    sharedWithCommunity: values.share,
  };
}

export function sameForm(a: VendorFormValues, b: VendorFormValues) {
  const events = (v: VendorFormValues) => [...v.eventIds].sort().join(",");
  return (
    a.name.trim() === b.name.trim() &&
    a.category === b.category &&
    a.city.trim() === b.city.trim() &&
    a.contactPerson.trim() === b.contactPerson.trim() &&
    a.phone.trim() === b.phone.trim() &&
    a.email.trim() === b.email.trim() &&
    a.mapsLink.trim() === b.mapsLink.trim() &&
    a.websiteLink.trim() === b.websiteLink.trim() &&
    a.status === b.status &&
    a.quote.trim() === b.quote.trim() &&
    a.quoteNote.trim() === b.quoteNote.trim() &&
    a.notes.trim() === b.notes.trim() &&
    events(a) === events(b) &&
    a.share === b.share
  );
}

/** The server names the paise field `quotePaise`; the form calls it `quote`. */
export function mapServerFields(fields: Record<string, string>): Record<string, string> {
  const { quotePaise, ...rest } = fields;
  return quotePaise ? { ...rest, quote: quotePaise } : rest;
}

export const FORM_FIELDS = [
  "name",
  "category",
  "city",
  "contactPerson",
  "phone",
  "email",
  "mapsLink",
  "websiteLink",
  "status",
  "quote",
  "quoteNote",
  "notes",
  "eventIds",
  "sharedWithCommunity",
];
