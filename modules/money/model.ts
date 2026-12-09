import "server-only";
import { type InferSchemaType, type Model, model, models, Schema } from "mongoose";
import { MAX_AMOUNT_PAISE } from "@/lib/money";
import {
  EXPENSE_CATEGORIES,
  MAX_DESCRIPTION,
  MAX_GIVER,
  MAX_ITEM,
  MAX_NOTE,
  MAX_PAID_BY,
  PAYMENT_MODES,
} from "./schema";

// expenses and gifts. See "Money and vendors" in docs/database-design.md. There are no budgets.

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const paise = {
  type: Number,
  min: 1,
  max: MAX_AMOUNT_PAISE,
  validate: { validator: (v: number) => v == null || Number.isInteger(v), message: "Whole paise" },
};

const expenseSchema = new Schema(
  {
    weddingId: { type: Schema.Types.ObjectId, ref: "Wedding", required: true },
    amountPaise: { ...paise, required: true },
    // YYYY-MM-DD, the day it was paid.
    date: { type: String, required: true, match: DATE_PATTERN },
    category: { type: String, required: true, enum: EXPENSE_CATEGORIES },
    description: { type: String, trim: true, maxlength: MAX_DESCRIPTION },
    eventId: { type: Schema.Types.ObjectId, ref: "Event" },
    vendorId: { type: Schema.Types.ObjectId, ref: "Vendor" },
    // A copy of the vendor's name, set when the vendor is deleted (and vendorId cleared), so the
    // expense stays readable. The same idea as a gift's giverName.
    vendorName: { type: String, trim: true, maxlength: 120 },
    // A person's name as typed: the payer may not be a member.
    paidBy: { type: String, required: true, trim: true, minlength: 1, maxlength: MAX_PAID_BY },
    mode: { type: String, required: true, enum: PAYMENT_MODES },
    note: { type: String, trim: true, maxlength: MAX_NOTE },
    // The one receipt photo: a ready file this wedding uploaded (modules/files).
    receiptFileId: { type: Schema.Types.ObjectId, ref: "FileRecord" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true, collection: "expenses" },
);
expenseSchema.index({ weddingId: 1, date: -1 });
expenseSchema.index({ weddingId: 1, vendorId: 1 });
expenseSchema.index(
  { receiptFileId: 1 },
  { unique: true, partialFilterExpression: { receiptFileId: { $exists: true } } },
);

const giftSchema = new Schema(
  {
    weddingId: { type: Schema.Types.ObjectId, ref: "Wedding", required: true },
    // A copy of the guest's name when a guest was picked, so it outlives the guest.
    giverName: { type: String, required: true, trim: true, minlength: 1, maxlength: MAX_GIVER },
    guestId: { type: Schema.Types.ObjectId, ref: "Guest" },
    // At least one of cashPaise and itemDescription: checked in the service.
    cashPaise: paise,
    itemDescription: { type: String, trim: true, maxlength: MAX_ITEM },
    eventId: { type: Schema.Types.ObjectId, ref: "Event" },
    returnGift: { type: String, trim: true, maxlength: MAX_ITEM },
    returnGiftDone: { type: Boolean, required: true, default: false },
    note: { type: String, trim: true, maxlength: MAX_NOTE },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true, collection: "gifts" },
);
giftSchema.index({ weddingId: 1, createdAt: -1 });

export type ExpenseAttrs = InferSchemaType<typeof expenseSchema>;
export type GiftAttrs = InferSchemaType<typeof giftSchema>;

export const Expense =
  (models.Expense as Model<ExpenseAttrs>) ?? model<ExpenseAttrs>("Expense", expenseSchema);
export const Gift = (models.Gift as Model<GiftAttrs>) ?? model<GiftAttrs>("Gift", giftSchema);
