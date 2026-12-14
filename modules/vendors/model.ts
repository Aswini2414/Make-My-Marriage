import "server-only";
import { type InferSchemaType, type Model, model, models, Schema } from "mongoose";
import { MAX_AMOUNT_PAISE } from "@/lib/money";
import {
  MAX_CITY,
  MAX_CONTACT,
  MAX_LINK,
  MAX_NAME,
  MAX_NOTES,
  MAX_QUOTE_NOTE,
  VENDOR_CATEGORIES,
  VENDOR_STATUSES,
} from "./schema";

// vendors (private to a wedding) and sharedVendors (the community directory). See "vendors" and
// "sharedVendors" in docs/database-design.md.

const vendorSchema = new Schema(
  {
    weddingId: { type: Schema.Types.ObjectId, ref: "Wedding", required: true },
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: MAX_NAME },
    category: { type: String, required: true, enum: VENDOR_CATEGORIES },
    // Title case, so the filter dropdown lists one "Hyderabad", not three spellings.
    city: { type: String, required: true, trim: true, minlength: 1, maxlength: MAX_CITY },
    contactPerson: { type: String, trim: true, maxlength: MAX_CONTACT },
    phone: { type: String, trim: true, maxlength: 20 },
    email: { type: String, trim: true, lowercase: true, maxlength: 254 },
    mapsLink: { type: String, trim: true, maxlength: MAX_LINK },
    websiteLink: { type: String, trim: true, maxlength: MAX_LINK },
    status: { type: String, required: true, enum: VENDOR_STATUSES, default: "shortlisted" },
    quotePaise: {
      type: Number,
      min: 1,
      max: MAX_AMOUNT_PAISE,
      validate: {
        validator: (v: number) => v == null || Number.isInteger(v),
        message: "Whole paise",
      },
    },
    quoteNote: { type: String, trim: true, maxlength: MAX_QUOTE_NOTE },
    notes: { type: String, trim: true, maxlength: MAX_NOTES },
    eventIds: { type: [{ type: Schema.Types.ObjectId, ref: "Event" }], default: [] },
    // True when THIS wedding has published the business details. A vendor copied from the
    // directory has a sharedVendorId but this stays false.
    sharedWithCommunity: { type: Boolean, required: true, default: false },
    sharedVendorId: { type: Schema.Types.ObjectId, ref: "SharedVendor" },
  },
  { timestamps: true, collection: "vendors" },
);
vendorSchema.index({ weddingId: 1, category: 1, status: 1 });
vendorSchema.index({ weddingId: 1, sharedVendorId: 1 });
// Whether any other wedding still shares an entry (so it can be removed when the last one stops).
vendorSchema.index(
  { sharedVendorId: 1, sharedWithCommunity: 1 },
  { partialFilterExpression: { sharedVendorId: { $exists: true } } },
);

export type VendorAttrs = InferSchemaType<typeof vendorSchema>;
export const Vendor =
  (models.Vendor as Model<VendorAttrs>) ?? model<VendorAttrs>("Vendor", vendorSchema);

// The directory holds business details ONLY. The three fields marked internal are never returned
// by any route: see `toSharedItem` in directory.ts, which names every field it does return.
const sharedVendorSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: MAX_NAME },
    category: { type: String, required: true, enum: VENDOR_CATEGORIES },
    city: { type: String, required: true, trim: true, minlength: 1, maxlength: MAX_CITY },
    phone: { type: String, trim: true, maxlength: 20 },
    mapsLink: { type: String, trim: true, maxlength: MAX_LINK },
    websiteLink: { type: String, trim: true, maxlength: MAX_LINK },
    // Goes up when another wedding adds the entry to its list; the directory is sorted by it.
    useCount: { type: Number, required: true, default: 1, min: 0 },
    hidden: { type: Boolean, required: true, default: false },
    // Internal: lower-cased name and city, so one business is one entry.
    matchKey: { type: String, required: true },
    // Internal: the wedding that published it first (the only one whose edits refresh it).
    addedByWeddingId: { type: Schema.Types.ObjectId, ref: "Wedding", required: true },
    // Internal: the weddings that reported it, one report each. At 3 the entry is hidden.
    reportedByWeddingIds: { type: [{ type: Schema.Types.ObjectId, ref: "Wedding" }], default: [] },
  },
  { timestamps: true, collection: "sharedVendors" },
);
sharedVendorSchema.index({ category: 1, city: 1, hidden: 1, useCount: -1 });
// Browsing with no category or city filter.
sharedVendorSchema.index({ hidden: 1, useCount: -1, _id: -1 });
sharedVendorSchema.index({ phone: 1 }, { partialFilterExpression: { phone: { $exists: true } } });
sharedVendorSchema.index({ matchKey: 1 }, { unique: true });

export type SharedVendorAttrs = InferSchemaType<typeof sharedVendorSchema>;
export const SharedVendor =
  (models.SharedVendor as Model<SharedVendorAttrs>) ??
  model<SharedVendorAttrs>("SharedVendor", sharedVendorSchema);
