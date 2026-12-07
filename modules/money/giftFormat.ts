import { formatPaise } from "@/lib/money";
import { cleanSearchText } from "@/lib/text";
import { amountError, amountToPaise, forLabel, paiseToInput } from "./format";
import { createGiftSchema, MAX_GIVER, MAX_ITEM, MAX_NOTE } from "./schema";
import type { GiftItem } from "./types";

// Helpers for the Money page, Gifts tab. Browser-safe: no server-only imports. The rules mirror
// modules/money/schema.ts; the server still checks everything again.

export const GIFT_PAGE_SIZE = 25;

// ---- filters in the address bar ----

export type GiftType = "cash" | "item";
export type ReturnFilter = "done" | "pending";

export type GiftFilterState = {
  /** Search text (giver, item, return gift and note). */
  q: string;
  eventId?: string;
  type?: GiftType;
  /** Done or pending; both only count gifts with a return gift written down. */
  returnGift?: ReturnFilter;
  /** 1-based. */
  page: number;
};

export const NO_GIFT_FILTERS: GiftFilterState = { q: "", page: 1 };

type Params = { get(name: string): string | null };

const OBJECT_ID = /^[0-9a-f]{24}$/i;

/** The page's filters from the address bar. Unknown or broken values are ignored. */
export function parseGiftFilters(params: Params): GiftFilterState {
  const event = params.get("event");
  const type = params.get("type");
  const returned = params.get("return");
  const page = Number(params.get("page"));
  return {
    q: cleanSearchText(params.get("q") ?? "", 100).trim(),
    ...(event && OBJECT_ID.test(event) ? { eventId: event } : {}),
    ...(type === "cash" || type === "item" ? { type } : {}),
    ...(returned === "done" || returned === "pending" ? { returnGift: returned } : {}),
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  };
}

/** An event id that is no longer one of the wedding's events is dropped. */
export function dropUnknownGiftEvent(
  filters: GiftFilterState,
  events: { id: string }[],
): GiftFilterState {
  if (!filters.eventId || events.some((e) => e.id === filters.eventId)) return filters;
  const { eventId: _gone, ...rest } = filters;
  void _gone;
  return rest;
}

/** The address bar's query string for these filters (empty when none). */
export function giftFiltersToQuery(filters: GiftFilterState): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.eventId) params.set("event", filters.eventId);
  if (filters.type) params.set("type", filters.type);
  if (filters.returnGift) params.set("return", filters.returnGift);
  if (filters.page > 1) params.set("page", String(filters.page));
  return params.toString();
}

/** The API's filter parameters, without paging: for the list and the export alike. */
function giftFilterParams(filters: GiftFilterState): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.eventId) params.set("eventId", filters.eventId);
  if (filters.type) params.set("type", filters.type);
  if (filters.returnGift) {
    params.set("returnGiftDone", filters.returnGift === "done" ? "true" : "false");
  }
  return params;
}

/** The list request for a page: `limit`, the filters and the cursor. */
export function giftListQuery(filters: GiftFilterState, cursor?: string): string {
  const params = giftFilterParams(filters);
  params.set("limit", String(GIFT_PAGE_SIZE));
  if (cursor) params.set("cursor", cursor);
  return params.toString();
}

export function giftExportPath(filters: GiftFilterState): string {
  const qs = giftFilterParams(filters).toString();
  return `/api/gifts/export${qs ? `?${qs}` : ""}`;
}

export const hasActiveGiftFilters = (f: GiftFilterState) =>
  !!(f.q || f.eventId || f.type || f.returnGift);

export type GiftFilterKey = "q" | "eventId" | "type" | "returnGift";
export type GiftFilterChip = { key: GiftFilterKey; label: string };

/** One chip for each active filter, in the order the filters are shown. */
export function giftFilterChips(
  f: GiftFilterState,
  events: { id: string; name: string }[],
): GiftFilterChip[] {
  const chips: GiftFilterChip[] = [];
  if (f.q) chips.push({ key: "q", label: `Search: ${f.q}` });
  if (f.eventId) {
    const name = events.find((e) => e.id === f.eventId)?.name ?? "Unknown event";
    chips.push({ key: "eventId", label: `Event: ${name}` });
  }
  if (f.type) chips.push({ key: "type", label: `Type: ${f.type === "cash" ? "Cash" : "Item"}` });
  if (f.returnGift) {
    chips.push({
      key: "returnGift",
      label: `Return gift: ${f.returnGift === "done" ? "Done" : "Pending"}`,
    });
  }
  return chips;
}

/** The filters without one of them, back on page 1. */
export function clearGiftFilter(f: GiftFilterState, key: GiftFilterKey): GiftFilterState {
  const next: GiftFilterState = { ...f, page: 1 };
  if (key === "q") next.q = "";
  else delete next[key];
  return next;
}

/** "12 return gifts are still to be given", shown beside the chips while Pending is on. */
export function pendingLine(count: number): string {
  if (count === 0) return "No return gifts are waiting to be given";
  return count === 1
    ? "1 return gift is still to be given"
    : `${count.toLocaleString("en-IN")} return gifts are still to be given`;
}

// ---- table cells ----

/** The Gift column: the cash, the item, or both. */
export function giftLabel(g: Pick<GiftItem, "cashPaise" | "itemDescription">): string {
  const cash = g.cashPaise ? formatPaise(g.cashPaise) : "";
  if (cash && g.itemDescription) return `${cash} · ${g.itemDescription}`;
  return cash || g.itemDescription || "—";
}

export type ReturnState = "none" | "pending" | "done";

/** "none" when no return gift is written down: the cell stays blank. */
export function returnState(g: Pick<GiftItem, "returnGift" | "returnGiftDone">): ReturnState {
  if (!g.returnGift) return "none";
  return g.returnGiftDone ? "done" : "pending";
}

export const giftEvent = forLabel;

export const giftDeleteLine = (g: Pick<GiftItem, "giverName">) =>
  `The gift from ${g.giverName} will be removed from the log. This can't be undone.`;

/** What a screen reader says for a row's Edit button. */
export const giftRowName = (g: GiftItem) => `${g.giverName}, ${giftLabel(g)}`;

// ---- the Add / Edit form ----

export type GiftFormValues = {
  /** The name in the Giver box. */
  giver: string;
  /** The guest picked from the guest list, or "" for a name typed by hand. */
  guestId: string;
  type: GiftType;
  /** What was typed in the rupee box, such as "25,100". */
  amount: string;
  item: string;
  eventId: string;
  note: string;
  /** "We gave a return gift". */
  returnOn: boolean;
  returnGift: string;
  /** "Already handed over". */
  handedOver: boolean;
};

export const emptyGiftForm = (): GiftFormValues => ({
  giver: "",
  guestId: "",
  type: "cash",
  amount: "",
  item: "",
  eventId: "",
  note: "",
  returnOn: false,
  returnGift: "",
  handedOver: false,
});

/** A gift with both cash and an item opens as Cash; its item text is kept until Item is chosen. */
export function formFromGift(g: GiftItem): GiftFormValues {
  return {
    giver: g.giverName,
    guestId: g.guestId ?? "",
    type: g.cashPaise ? "cash" : "item",
    amount: g.cashPaise ? paiseToInput(g.cashPaise) : "",
    item: g.itemDescription ?? "",
    eventId: g.eventId ?? "",
    note: g.note ?? "",
    returnOn: !!g.returnGift,
    returnGift: g.returnGift ?? "",
    handedOver: g.returnGiftDone,
  };
}

export const GIVER_MESSAGE = "Who gave this gift?";
export const NOTHING_GIVEN_MESSAGE = "Enter an amount or describe the gift.";
export const RETURN_GIFT_MESSAGE = "Say what was given back.";

/** The body fields of the gift being worked on, as the server's schema reads them. */
function schemaInput(values: GiftFormValues) {
  const paise = values.type === "cash" ? amountToPaise(values.amount) : null;
  return {
    giverName: values.giver,
    cashPaise: paise ?? undefined,
    itemDescription: values.type === "item" ? values.item : undefined,
    eventId: values.eventId || undefined,
    returnGift: values.returnOn ? values.returnGift : undefined,
    note: values.note || undefined,
  };
}

/**
 * The same checks the server runs, so errors show before sending. Returns `{ field: message }`,
 * empty when the form is fine. Fields: giver, amount, item, note, returnGift, eventId.
 */
export function validateGiftForm(values: GiftFormValues): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!values.giver.trim()) errors.giver = GIVER_MESSAGE;
  if (values.type === "cash") {
    errors.amount = amountError(values.amount) ?? "";
    if (values.amount.trim() === "") errors.amount = NOTHING_GIVEN_MESSAGE;
  } else if (!values.item.trim()) {
    errors.item = NOTHING_GIVEN_MESSAGE;
  }
  if (values.returnOn && !values.returnGift.trim()) errors.returnGift = RETURN_GIFT_MESSAGE;
  for (const key of Object.keys(errors)) if (!errors[key]) delete errors[key];

  // Length and character rules, from the server's schema.
  const parsed = createGiftSchema.safeParse(schemaInput(values));
  if (!parsed.success) {
    const field = {
      giverName: "giver",
      cashPaise: "amount",
      itemDescription: "item",
      returnGift: "returnGift",
      note: "note",
      eventId: "eventId",
    } as const;
    for (const issue of parsed.error.issues) {
      const key = field[String(issue.path[0]) as keyof typeof field];
      if (key) errors[key] ??= issue.message;
    }
  }
  return errors;
}

/**
 * The body to send. Adding leaves an empty optional field out; editing sends null, which clears
 * it. Choosing Cash clears the item and the other way round, except that a gift that already had
 * both keeps its item while it stays on Cash.
 */
export function toGiftPayload(values: GiftFormValues, original?: GiftItem) {
  const editing = !!original;
  const empty = editing ? null : undefined;
  const note = values.note.trim();
  const keepsBoth = !!original?.cashPaise && !!original.itemDescription;
  const returnGift = values.returnOn ? values.returnGift.trim() : "";
  const cash = values.type === "cash";
  return {
    giverName: values.giver.trim(),
    guestId: values.guestId || empty,
    cashPaise: cash ? amountToPaise(values.amount)! : empty,
    itemDescription: cash ? (keepsBoth ? undefined : empty) : values.item.trim(),
    eventId: values.eventId || empty,
    returnGift: returnGift || empty,
    returnGiftDone: !!returnGift && values.handedOver,
    note: note || empty,
  };
}

export const sameGiftForm = (a: GiftFormValues, b: GiftFormValues) =>
  a.giver.trim() === b.giver.trim() &&
  a.guestId === b.guestId &&
  a.type === b.type &&
  a.amount.trim() === b.amount.trim() &&
  a.item.trim() === b.item.trim() &&
  a.eventId === b.eventId &&
  a.note.trim() === b.note.trim() &&
  a.returnOn === b.returnOn &&
  a.returnGift.trim() === b.returnGift.trim() &&
  a.handedOver === b.handedOver;

export const GIFT_LIMITS = { giver: MAX_GIVER, item: MAX_ITEM, note: MAX_NOTE };
