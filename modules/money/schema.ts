import { z } from "zod";
import { addYears, todayIST } from "@/lib/dates";
import { MAX_AMOUNT_PAISE, rupeesToPaise } from "@/lib/money";
import { hasNoNullByte } from "@/lib/text";
import { hasNoControlChars, NO_CONTROL_CHARS } from "@/modules/auth/schema";
import { NOTES_CONTROL } from "@/modules/events/schema";
import { calendarDate } from "@/modules/weddings/schema";

// Zod schemas for the Money routes, shared by the API and (5B on) the Money page.
// Field rules mirror "expenses" and "gifts" in docs/database-design.md. No server-only imports:
// the browser uses this file.

export const EXPENSE_CATEGORIES = [
  "venue",
  "catering",
  "decoration",
  "photography_video",
  "clothing",
  "jewellery",
  "makeup_mehendi",
  "music_entertainment",
  "invitations_printing",
  "gifts_return_gifts",
  "priest_rituals",
  "travel",
  "other",
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  venue: "Venue",
  catering: "Catering",
  decoration: "Decoration",
  photography_video: "Photography and video",
  clothing: "Clothing",
  jewellery: "Jewellery",
  makeup_mehendi: "Makeup and mehendi",
  music_entertainment: "Music and entertainment",
  invitations_printing: "Invitations and printing",
  gifts_return_gifts: "Gifts and return gifts",
  priest_rituals: "Priest and rituals",
  travel: "Travel",
  other: "Other",
};

export const PAYMENT_MODES = ["cash", "upi", "card", "bank_transfer"] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

export const MODE_LABELS: Record<PaymentMode, string> = {
  cash: "Cash",
  upi: "UPI",
  card: "Card",
  bank_transfer: "Bank transfer",
};

export const MAX_DESCRIPTION = 200;
export const MAX_PAID_BY = 80;
export const MAX_NOTE = 500;
export const MAX_GIVER = 100;
export const MAX_ITEM = 200;
/** The same window as task due dates, so a spreadsheet can always show the date. */
export const EXPENSE_YEARS_BACK = 5;
export const EXPENSE_YEARS_AHEAD = 10;

export const AMOUNT_MESSAGE = "Enter an amount from ₹0.01 to ₹100 crore, with up to 2 decimals.";
export const GIFT_EMPTY_MESSAGE = "Enter a cash amount, describe the item, or both.";
export const CATEGORY_MESSAGE = "Choose one of the listed categories.";

/** Whole paise, as the API takes it. A fraction of a paisa is refused, never rounded. */
export const amountPaise = z
  .number({ error: AMOUNT_MESSAGE })
  .int(AMOUNT_MESSAGE)
  .min(1, AMOUNT_MESSAGE)
  .max(MAX_AMOUNT_PAISE, AMOUNT_MESSAGE);

/** What someone types in a rupee box ("80,000.50") → paise. For forms. */
export const rupeeAmount = z.string({ error: AMOUNT_MESSAGE }).transform((text, ctx) => {
  const paise = rupeesToPaise(text);
  if (paise !== null && paise >= 1 && paise <= MAX_AMOUNT_PAISE) return paise;
  ctx.addIssue({ code: "custom", message: AMOUNT_MESSAGE });
  return z.NEVER;
});

/** A gift needs cash, an item, or both. */
export const giftHasValue = (gift: {
  cashPaise?: number | null;
  itemDescription?: string | null;
}) => !!gift.cashPaise || !!gift.itemDescription?.trim();

const objectId = (message: string) =>
  z.string({ error: message }).regex(/^[0-9a-f]{24}$/i, message);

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
const note = z
  .string({ error: "Enter text." })
  .trim()
  .max(MAX_NOTE, `Use at most ${MAX_NOTE} characters.`)
  .refine((v) => !NOTES_CONTROL.test(v), NO_CONTROL_CHARS);

const DATE_MESSAGE = "Choose the date it was paid.";
// Today is worked out on each check, so a long-open page never uses a stale date.
const expenseDate = calendarDate(DATE_MESSAGE).refine((v) => {
  const today = todayIST();
  return v >= addYears(today, -EXPENSE_YEARS_BACK) && v <= addYears(today, EXPENSE_YEARS_AHEAD);
}, "Choose a date from the last five years to the next ten.");

// Whether it is in the list is the service's check, which answers UNKNOWN_CATEGORY.
const category = z.string({ error: CATEGORY_MESSAGE }).trim().min(1, CATEGORY_MESSAGE).max(60);
const mode = z.enum(PAYMENT_MODES, { error: "Choose how it was paid." });
const paidBy = requiredLine("Enter who paid.", MAX_PAID_BY);
const giverName = requiredLine("Enter who gave it.", MAX_GIVER);
const eventId = objectId("Choose an event from the list.");
const guestId = objectId("Choose a guest from the list.");
const vendorId = objectId("Choose a vendor from your list.");
/** The one message for every receipt that can't be used, so it says nothing about why. */
export const RECEIPT_MESSAGE = "Upload the receipt again.";
const receiptFileId = objectId(RECEIPT_MESSAGE);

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

// ---- expenses ----

export const createExpenseSchema = z.object({
  amountPaise,
  date: expenseDate,
  category,
  paidBy,
  mode,
  description: optional(line(MAX_DESCRIPTION)),
  eventId: optional(eventId),
  vendorId: optional(vendorId),
  note: optional(note),
  receiptFileId: optional(receiptFileId),
});

export const updateExpenseSchema = z
  .object({
    amountPaise: amountPaise.optional(),
    date: expenseDate.optional(),
    category: category.optional(),
    paidBy: paidBy.optional(),
    mode: mode.optional(),
    description: clearable(line(MAX_DESCRIPTION)),
    eventId: clearable(eventId),
    vendorId: clearable(vendorId),
    note: clearable(note),
    receiptFileId: clearable(receiptFileId),
  })
  .refine(changesSomething, somethingToChange);

const search = optional(
  z
    .string()
    .trim()
    .max(100, "Use at most 100 characters.")
    // The database cannot search for a null byte, so that alone is refused.
    .refine(hasNoNullByte, NO_CONTROL_CHARS),
);

const expenseFilterShape = {
  category: optional(category),
  eventId: optional(eventId),
  vendorId: optional(vendorId),
  mode: optional(mode),
  paidBy: optional(z.string().trim().max(MAX_PAID_BY)),
  from: optional(calendarDate("Choose a valid date.")),
  to: optional(calendarDate("Choose a valid date.")),
  q: search,
};
const paging = {
  limit: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(100).default(50)),
  cursor: optional(z.string().max(600)),
};

/** The filters of the list and the export alike. */
export const expenseFilters = z.object(expenseFilterShape);
export const listExpensesQuery = z.object({ ...expenseFilterShape, ...paging });

// ---- gifts ----

export const createGiftSchema = z
  .object({
    // May be left out when a guest is picked: the guest's name is used.
    giverName: optional(giverName),
    guestId: optional(guestId),
    cashPaise: optional(amountPaise),
    itemDescription: optional(line(MAX_ITEM)),
    eventId: optional(eventId),
    returnGift: optional(line(MAX_ITEM)),
    returnGiftDone: z.boolean({ error: "Say whether it is done." }).default(false),
    note: optional(note),
  })
  .refine((v) => !!v.giverName || !!v.guestId, {
    path: ["giverName"],
    message: "Enter who gave it, or pick a guest.",
  });

export const updateGiftSchema = z
  .object({
    giverName: giverName.optional(),
    guestId: clearable(guestId),
    cashPaise: clearable(amountPaise),
    itemDescription: clearable(line(MAX_ITEM)),
    eventId: clearable(eventId),
    returnGift: clearable(line(MAX_ITEM)),
    returnGiftDone: z.boolean({ error: "Say whether it is done." }).optional(),
    note: clearable(note),
  })
  .refine(changesSomething, somethingToChange);

const giftFilterShape = {
  eventId: optional(eventId),
  returnGiftDone: optional(z.enum(["true", "false"]).transform((v) => v === "true")),
  type: optional(z.enum(["cash", "item"], { error: "Choose cash or item." })),
  q: search,
};

export const giftFilters = z.object(giftFilterShape);
export const listGiftsQuery = z.object({ ...giftFilterShape, ...paging });

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type UpdateExpenseInput = z.infer<typeof updateExpenseSchema>;
export type ExpenseFilters = z.infer<typeof expenseFilters>;
export type ListExpensesQuery = z.infer<typeof listExpensesQuery>;
export type CreateGiftInput = z.infer<typeof createGiftSchema>;
export type UpdateGiftInput = z.infer<typeof updateGiftSchema>;
export type GiftFilters = z.infer<typeof giftFilters>;
export type ListGiftsQuery = z.infer<typeof listGiftsQuery>;
