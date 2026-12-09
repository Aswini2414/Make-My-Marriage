import "server-only";
import { connectDb } from "@/lib/db";
import { toObjectId } from "@/lib/ids";
import { paiseToRupees } from "@/lib/money";
import { xlsxCell } from "@/lib/spreadsheet";
import { type Cell, text, workbook } from "@/modules/money/export";
import { Vendor } from "./model";
import {
  MAX_VENDORS,
  VENDOR_CATEGORY_LABELS,
  VENDOR_STATUS_LABELS,
  type VendorFilters,
} from "./schema";
import { toVendorItems, vendorMatch } from "./service";
import type { VendorDoc } from "./share";

// "My vendors" as an Excel file: the same filters as the list. Every text cell goes through
// `xlsxCell`, so nothing typed by a person can run as a formula. There is no notes column, and no
// total row: the quotes of rejected vendors would make a total misleading (the summary has it).

/** A phone number is stored as "+91 98480 12345", which `xlsxCell` would prefix with a quote. */
const NORMALISED_PHONE = /^\+?\d[\d ]*$/;
const phone = (value: string | undefined): Cell =>
  value ? (NORMALISED_PHONE.test(value) ? value : xlsxCell(value)) : null;

export async function exportVendors(weddingId: string, filters: VendorFilters) {
  await connectDb();
  const wid = toObjectId(weddingId);
  // A wedding keeps at most MAX_VENDORS vendors, so this is always the whole list.
  const docs = await Vendor.find(vendorMatch(wid, filters))
    .collation({ locale: "en", strength: 2 })
    .sort({ name: 1, _id: 1 })
    .limit(MAX_VENDORS)
    .lean<VendorDoc[]>();
  const items = await toVendorItems(wid, docs);
  return workbook(
    "Vendors",
    [
      { header: "Name", width: 30 },
      { header: "Category", width: 24 },
      { header: "City", width: 18 },
      { header: "Contact person", width: 24 },
      { header: "Phone", width: 18 },
      { header: "Email", width: 28 },
      { header: "Status", width: 14 },
      { header: "Quote (₹)", width: 18, kind: "rupees" },
      { header: "Quote note", width: 28 },
      { header: "Paid so far (₹)", width: 18, kind: "rupees" },
      { header: "Events", width: 32 },
      { header: "Maps link", width: 40 },
      { header: "Website link", width: 40 },
    ],
    items.map((v) => [
      text(v.name),
      VENDOR_CATEGORY_LABELS[v.category],
      text(v.city),
      text(v.contactPerson),
      phone(v.phone),
      text(v.email),
      VENDOR_STATUS_LABELS[v.status],
      v.quotePaise ? paiseToRupees(v.quotePaise) : null,
      text(v.quoteNote),
      paiseToRupees(v.paidPaise),
      text(v.eventNames.join("; ")),
      text(v.mapsLink),
      text(v.websiteLink),
    ]),
  );
}
