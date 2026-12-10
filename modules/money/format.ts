import { formatShortDate } from "@/lib/dates";
import { formatPaise, MAX_AMOUNT_PAISE, rupeesToPaise } from "@/lib/money";
import { cleanSearchText } from "@/lib/text";
import {
  AMOUNT_MESSAGE,
  CATEGORY_LABELS,
  createExpenseSchema,
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
  MAX_PAID_BY,
  MODE_LABELS,
  PAYMENT_MODES,
  type PaymentMode,
} from "./schema";
import type { ExpenseItem } from "./types";

// Helpers for the Money page (Expenses tab). Browser-safe: no server-only imports, so the page,
// its components and the tests share them. The rules mirror modules/money/schema.ts; the server
// still checks everything again.

export const PAGE_SIZE = 25;
/** The breakdown lists show this many lines. */
export const TOP_LINES = 6;

// ---- filters in the address bar ----

export type ExpenseFilterState = {
  /** Search text (description, paid by and note). */
  q: string;
  category?: ExpenseCategory;
  eventId?: string;
  /** Only the expenses paid to this vendor. */
  vendorId?: string;
  mode?: PaymentMode;
  paidBy?: string;
  /** YYYY-MM-DD, inclusive. */
  from?: string;
  to?: string;
  /** 1-based. */
  page: number;
};

export const NO_FILTERS: ExpenseFilterState = { q: "", page: 1 };

type Params = { get(name: string): string | null };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const OBJECT_ID = /^[0-9a-f]{24}$/i;

/** A day that exists: "2027-02-30" and "2027-13-01" look right but are not. */
function realDay(value: string | null): string | undefined {
  if (!value || !DAY.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? value : undefined;
}

/** The page's filters from the address bar. Unknown or broken values are ignored. */
export function parseExpenseFilters(params: Params): ExpenseFilterState {
  const category = params.get("category");
  const mode = params.get("mode");
  // Ids are stored in lower case; matched against the wedding's lists exactly, so read them so.
  const event = params.get("event")?.toLowerCase();
  const vendor = params.get("vendor")?.toLowerCase();
  const paidBy = cleanSearchText(params.get("paidBy") ?? "", MAX_PAID_BY).trim();
  const page = Number(params.get("page"));
  const validFrom = realDay(params.get("from"));
  const validTo = realDay(params.get("to"));
  return {
    q: cleanSearchText(params.get("q") ?? "", 100).trim(),
    ...(category && (EXPENSE_CATEGORIES as readonly string[]).includes(category)
      ? { category: category as ExpenseCategory }
      : {}),
    ...(event && OBJECT_ID.test(event) ? { eventId: event } : {}),
    ...(vendor && OBJECT_ID.test(vendor) ? { vendorId: vendor } : {}),
    ...(mode && (PAYMENT_MODES as readonly string[]).includes(mode)
      ? { mode: mode as PaymentMode }
      : {}),
    ...(paidBy ? { paidBy } : {}),
    ...(validFrom ? { from: validFrom } : {}),
    // An end before the start is dropped, not turned into an empty list.
    ...(validTo && !(validFrom && validTo < validFrom) ? { to: validTo } : {}),
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  };
}

/** An event id that is no longer one of the wedding's events is dropped. */
export function dropUnknownEvent(
  filters: ExpenseFilterState,
  events: { id: string }[],
): ExpenseFilterState {
  if (!filters.eventId || events.some((e) => e.id === filters.eventId)) return filters;
  const { eventId: _gone, ...rest } = filters;
  void _gone;
  return rest;
}

/** A vendor id that is no longer one of the wedding's vendors is dropped. */
export function dropUnknownVendor(
  filters: ExpenseFilterState,
  vendors: { id: string }[],
): ExpenseFilterState {
  if (!filters.vendorId || vendors.some((v) => v.id === filters.vendorId)) return filters;
  const { vendorId: _gone, ...rest } = filters;
  void _gone;
  return rest;
}

/**
 * "Add payment" on a vendor's page links to /money?addExpense=1&vendorId=<id>. The Add panel
 * opens with that vendor only when it is one of this wedding's vendors; any other id (unknown,
 * another wedding's, malformed) means the link is ignored.
 */
export function resolveAutoAdd(
  params: Params,
  vendors: { id: string }[],
): { vendorId: string } | undefined {
  if (params.get("addExpense") !== "1") return undefined;
  const wanted = params.get("vendorId")?.toLowerCase();
  if (!wanted || !OBJECT_ID.test(wanted)) return undefined;
  return vendors.some((v) => v.id === wanted) ? { vendorId: wanted } : undefined;
}

/** The address bar's query string for these filters (empty when none). */
export function expenseFiltersToQuery(filters: ExpenseFilterState): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.category) params.set("category", filters.category);
  if (filters.eventId) params.set("event", filters.eventId);
  if (filters.vendorId) params.set("vendor", filters.vendorId);
  if (filters.mode) params.set("mode", filters.mode);
  if (filters.paidBy) params.set("paidBy", filters.paidBy);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.page > 1) params.set("page", String(filters.page));
  return params.toString();
}

/** The API's filter parameters, without paging: for the list and the export alike. */
export function filterParams(filters: ExpenseFilterState): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.category) params.set("category", filters.category);
  if (filters.eventId) params.set("eventId", filters.eventId);
  if (filters.vendorId) params.set("vendorId", filters.vendorId);
  if (filters.mode) params.set("mode", filters.mode);
  if (filters.paidBy) params.set("paidBy", filters.paidBy);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  return params;
}

/** The list request for a page: `limit`, the filters and the cursor. */
export function listQuery(filters: ExpenseFilterState, cursor?: string): string {
  const params = filterParams(filters);
  params.set("limit", String(PAGE_SIZE));
  if (cursor) params.set("cursor", cursor);
  return params.toString();
}

export function exportPath(filters: ExpenseFilterState): string {
  const qs = filterParams(filters).toString();
  return `/api/expenses/export${qs ? `?${qs}` : ""}`;
}

export const hasActiveFilters = (f: ExpenseFilterState) =>
  !!(f.q || f.category || f.eventId || f.vendorId || f.mode || f.paidBy || f.from || f.to);

export type FilterKey =
  "q" | "category" | "eventId" | "vendorId" | "mode" | "paidBy" | "from" | "to";
export type FilterChip = { key: FilterKey; label: string };

/** One chip for each active filter, in the order the filters are shown. */
export function filterChips(
  f: ExpenseFilterState,
  events: { id: string; name: string }[],
  vendors: { id: string; name: string }[] = [],
): FilterChip[] {
  const chips: FilterChip[] = [];
  if (f.q) chips.push({ key: "q", label: `Search: ${f.q}` });
  if (f.category)
    chips.push({ key: "category", label: `Category: ${CATEGORY_LABELS[f.category]}` });
  if (f.eventId) {
    const name = events.find((e) => e.id === f.eventId)?.name ?? "Unknown event";
    chips.push({ key: "eventId", label: `Event: ${name}` });
  }
  if (f.vendorId) {
    const name = vendors.find((v) => v.id === f.vendorId)?.name ?? "Unknown vendor";
    chips.push({ key: "vendorId", label: `Vendor: ${name}` });
  }
  if (f.mode) chips.push({ key: "mode", label: `Mode: ${MODE_LABELS[f.mode]}` });
  if (f.paidBy) chips.push({ key: "paidBy", label: `Paid by: ${f.paidBy}` });
  if (f.from) chips.push({ key: "from", label: `From: ${formatShortDate(f.from)}` });
  if (f.to) chips.push({ key: "to", label: `To: ${formatShortDate(f.to)}` });
  return chips;
}

/** The filters without one of them, back on page 1. */
export function clearFilter(f: ExpenseFilterState, key: FilterKey): ExpenseFilterState {
  const next: ExpenseFilterState = { ...f, page: 1 };
  if (key === "q") next.q = "";
  else delete next[key];
  return next;
}

// ---- the breakdown panel ----

export type BarRow = { key: string; name: string; amount: string; percent: number };

/**
 * The top six lines of a breakdown, each with its amount and a bar relative to the largest in
 * the list (the largest is 100). A non-zero amount always shows a sliver.
 */
export function barRows<T>(
  rows: T[],
  read: (row: T) => { key: string; name: string; paise: number },
  max = TOP_LINES,
): BarRow[] {
  const lines = rows.slice(0, max).map(read);
  const largest = Math.max(0, ...lines.map((l) => l.paise));
  return lines.map((l) => ({
    key: l.key,
    name: l.name,
    amount: formatPaise(l.paise),
    percent: largest === 0 || l.paise <= 0 ? 0 : Math.max(2, Math.round((l.paise / largest) * 100)),
  }));
}

// ---- table cells ----

/** The event, or "General" for an expense with none (the API sends no name then). */
export const forLabel = (item: Pick<ExpenseItem, "eventName">) => item.eventName ?? "General";

export const dateLabel = (date: string) => formatShortDate(date);

/** True when any row has a vendor, or the name kept from a vendor that was deleted. */
export const hasAnyVendor = (items: Pick<ExpenseItem, "vendorId" | "vendorName">[]) =>
  items.some((i) => !!i.vendorId || !!i.vendorName);

/** "Total of all expenses", or of the rows that match while filters are on. */
export const totalLabel = (filtered: boolean) =>
  filtered ? "Total of the rows matching these filters" : "Total of all expenses";

/** The first line of the note, or the description, or the category: what the expense was for. */
export function expenseTitle(item: ExpenseItem): string {
  const line = (item.description || item.note || "").split(/\r?\n/)[0]!.trim();
  if (!line) return CATEGORY_LABELS[item.category];
  return line.length > 40 ? `${line.slice(0, 39).trimEnd()}…` : line;
}

export function deleteSummaryLine(item: ExpenseItem): string {
  return `${expenseTitle(item)}, ${formatPaise(item.amountPaise)} on ${dateLabel(item.date)} will be removed from the log. This can't be undone.`;
}

/** The text a screen reader gets for an amount: "₹1,20,000" is read as rupees. */
export const amountLabel = (paise: number) => formatPaise(paise);

// ---- the Add / Edit form ----

export type ExpenseFormValues = {
  /** What was typed in the rupee box, such as "1,20,000". */
  amount: string;
  date: string;
  category: string;
  eventId: string;
  /** The vendor paid, or "" for none. */
  vendorId: string;
  paidBy: string;
  mode: PaymentMode | "";
  note: string;
};

export function emptyForm(today: string, vendorId = ""): ExpenseFormValues {
  return {
    amount: "",
    date: today,
    category: "",
    eventId: "",
    vendorId,
    paidBy: "",
    mode: "",
    note: "",
  };
}

/** Paise as the rupee box shows them: 12000000 → "1,20,000", 12050 → "120.50". */
export function paiseToInput(paise: number): string {
  const text = formatPaise(paise).replace("₹", "");
  return text;
}

/**
 * The Vendor field's value for an expense whose vendor was deleted but whose name is kept. It is
 * a choice of its own, so picking "No vendor" is a real change that clears the name.
 */
export const KEPT_VENDOR = "kept";

export function formFromExpense(item: ExpenseItem): ExpenseFormValues {
  return {
    amount: paiseToInput(item.amountPaise),
    date: item.date,
    category: item.category,
    eventId: item.eventId ?? "",
    vendorId: item.vendorId ?? (item.vendorName ? KEPT_VENDOR : ""),
    paidBy: item.paidBy,
    mode: item.mode,
    note: item.note ?? "",
  };
}

/** The message for a typed amount that cannot be saved, or undefined when it can. */
export function amountError(text: string): string | undefined {
  const raw = text.replace(/^[\s₹]+|\s+$/g, "");
  if (raw === "") return "Enter the amount.";
  // Commas only as digit grouping (80,000 or 8,00,000), never "1,2,3"; no spaces inside.
  const [whole = "", ...rest] = raw.split(".");
  const grouped = /^\d{1,3}(,\d{3})+$/.test(whole) || /^\d{1,2}(,\d{2})*,\d{3}$/.test(whole);
  if (/[\s,]/.test(whole) && !grouped) return AMOUNT_MESSAGE;
  if (/\s/.test(rest.join("."))) return AMOUNT_MESSAGE;
  const typed = raw.replace(/,/g, "");
  if (!/^\d+(\.\d*)?$/.test(typed)) return AMOUNT_MESSAGE;
  if (/\.\d{3,}/.test(typed)) return "Use at most 2 decimals.";
  const paise = rupeesToPaise(typed);
  if (paise === null) return AMOUNT_MESSAGE;
  if (paise < 1) return "Enter an amount greater than zero.";
  if (paise > MAX_AMOUNT_PAISE) return AMOUNT_MESSAGE;
  return undefined;
}

/** What was typed in the rupee box as paise, or null when it cannot be saved. */
export function amountToPaise(text: string): number | null {
  return amountError(text) ? null : rupeesToPaise(text);
}

/**
 * The same checks the server runs, so errors show before sending. Returns `{ field: message }`,
 * empty when the form is fine. Fields: amount, date, category, paidBy, mode, note, eventId.
 */
export function validateExpenseForm(values: ExpenseFormValues): Record<string, string> {
  const errors: Record<string, string> = {};
  const amount = amountError(values.amount);
  if (amount) errors.amount = amount;
  if (!values.category) errors.category = "Choose a category.";
  else if (!(EXPENSE_CATEGORIES as readonly string[]).includes(values.category)) {
    errors.category = "Choose one of the listed categories.";
  }
  const parsed = createExpenseSchema.safeParse({
    amountPaise: amountToPaise(values.amount) ?? 1,
    date: values.date,
    category: values.category || "other",
    paidBy: values.paidBy,
    mode: values.mode,
    note: values.note,
    eventId: values.eventId,
  });
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0] ?? "");
      if (field && field !== "amountPaise" && field !== "category") errors[field] ??= issue.message;
    }
  }
  return errors;
}

/**
 * The body to send. An empty optional field is left out when adding and sent as null when
 * editing, which clears it (for the vendor too: "No vendor").
 */
export function toPayload(values: ExpenseFormValues, editing: boolean) {
  const note = values.note.trim();
  const body: {
    amountPaise: number;
    date: string;
    category: string;
    paidBy: string;
    mode: PaymentMode;
    eventId: string | null | undefined;
    vendorId?: string | null;
    note: string | null | undefined;
  } = {
    amountPaise: amountToPaise(values.amount)!,
    date: values.date,
    category: values.category,
    paidBy: values.paidBy.trim(),
    mode: values.mode as PaymentMode,
    eventId: values.eventId || (editing ? null : undefined),
    note: note || (editing ? null : undefined),
  };
  // Left out entirely when adding without a vendor, or when keeping a deleted vendor's name;
  // null clears either when editing.
  if (values.vendorId === KEPT_VENDOR) return body;
  if (values.vendorId) body.vendorId = values.vendorId;
  else if (editing) body.vendorId = null;
  return body;
}

export const sameForm = (a: ExpenseFormValues, b: ExpenseFormValues) =>
  a.amount.trim() === b.amount.trim() &&
  a.date === b.date &&
  a.category === b.category &&
  a.eventId === b.eventId &&
  a.vendorId === b.vendorId &&
  a.paidBy.trim() === b.paidBy.trim() &&
  a.mode === b.mode &&
  a.note.trim() === b.note.trim();
