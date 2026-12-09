import "server-only";
import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { todayIST } from "@/lib/dates";
import { connectDb } from "@/lib/db";
import { ApiError } from "@/lib/errors";
import { toObjectId } from "@/lib/ids";
import { paiseToRupees } from "@/lib/money";
import { xlsxCell } from "@/lib/spreadsheet";
import { expenseMatch, toExpenseItems } from "./expenses";
import { type GiftDoc, giftMatch, toGiftItems } from "./gifts";
import { Expense, Gift } from "./model";
import { CATEGORY_LABELS, type ExpenseFilters, type GiftFilters, MODE_LABELS } from "./schema";

// The Money Excel files. Every text cell goes through `xlsxCell` (`safeCell` for .xlsx), so
// nothing typed by a person can run as a formula or spoil the file. No formulas are written at all: totals are added up here, in paise.

/** More rows than this is refused, never cut short: a total over part of the log would mislead. */
export const MAX_EXPORT_ROWS = 5000;

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Indian grouping (12,34,567.00): crores, lakhs, then thousands. */
export const RUPEE_FORMAT =
  "[>=10000000]##\\,##\\,##\\,##0.00;[>=100000]##\\,##\\,##0.00;##,##0.00";
/**
 * ₹100 crore and more (1,00,00,00,000.00): one more group than the format above can show, and a
 * number format may hold only two conditions. So just those cells get this one.
 */
export const HUGE_RUPEE_FORMAT = "##\\,##\\,##\\,##\\,##0.00";
const HUGE_FROM = 1_000_000_000;
export const DATE_FORMAT = "dd mmm yyyy";

export type Column = { header: string; width: number; kind?: "date" | "rupees" };
export type Cell = string | number | Date | null;

export const text = (value: string | undefined): Cell => (value ? xlsxCell(value) : null);
/** A calendar day as a real date cell. Midnight UTC, which is how exceljs counts days. */
const day = (date: string) => new Date(`${date}T00:00:00Z`);

function tooMany(): ApiError {
  const message = `That is more than ${MAX_EXPORT_ROWS.toLocaleString("en-IN")} rows. Narrow the filters and export again.`;
  return new ApiError("VALIDATION_FAILED", message, { fields: { filters: message } });
}

export async function workbook(
  name: string,
  columns: Column[],
  rows: Cell[][],
  /** The total row: its amount, in the column with `kind: "rupees"`. Left out: no total row. */
  totalPaise?: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
  sheet.columns = columns.map((c) => ({
    header: c.header,
    width: c.width,
    ...(c.kind ? { style: { numFmt: c.kind === "date" ? DATE_FORMAT : RUPEE_FORMAT } } : {}),
  }));
  sheet.addRows(rows);
  if (totalPaise !== undefined) {
    const total: Cell[] = columns.map((c) =>
      c.kind === "rupees" ? paiseToRupees(totalPaise) : null,
    );
    total[0] = "Total";
    sheet.addRow(total).font = { bold: true };
  }
  sheet.getRow(1).font = { bold: true };
  columns.forEach((c, i) => {
    if (c.kind !== "rupees") return;
    sheet.getColumn(i + 1).eachCell((cell) => {
      if (typeof cell.value === "number" && cell.value >= HUGE_FROM) {
        cell.numFmt = HUGE_RUPEE_FORMAT;
      }
    });
  });
  return new Uint8Array(await book.xlsx.writeBuffer());
}

export async function exportExpenses(weddingId: string, filters: ExpenseFilters) {
  await connectDb();
  const wid = toObjectId(weddingId);
  const found = await Expense.find(expenseMatch(wid, filters))
    .sort({ date: -1, _id: -1 })
    .limit(MAX_EXPORT_ROWS + 1)
    .lean();
  if (found.length > MAX_EXPORT_ROWS) throw tooMany();
  const items = await toExpenseItems(wid, found);
  return workbook(
    "Expenses",
    [
      { header: "Date", width: 14, kind: "date" },
      { header: "Category", width: 26 },
      { header: "Description", width: 36 },
      { header: "Amount (₹)", width: 18, kind: "rupees" },
      { header: "Event", width: 22 },
      { header: "Vendor", width: 26 },
      { header: "Paid by", width: 24 },
      { header: "Payment mode", width: 16 },
      { header: "Note", width: 40 },
      { header: "Recorded by", width: 22 },
      { header: "Receipt", width: 10 },
    ],
    items.map((e) => [
      day(e.date),
      CATEGORY_LABELS[e.category],
      text(e.description),
      paiseToRupees(e.amountPaise),
      text(e.eventName),
      text(e.vendorName),
      text(e.paidBy),
      MODE_LABELS[e.mode],
      text(e.note),
      text(e.createdBy.name),
      e.hasReceipt ? "Yes" : "No",
    ]),
    items.reduce((sum, e) => sum + e.amountPaise, 0),
  );
}

export async function exportGifts(weddingId: string, filters: GiftFilters) {
  await connectDb();
  const wid = toObjectId(weddingId);
  const found = await Gift.find(giftMatch(wid, filters))
    .sort({ createdAt: -1, _id: -1 })
    .limit(MAX_EXPORT_ROWS + 1)
    .lean<GiftDoc[]>();
  if (found.length > MAX_EXPORT_ROWS) throw tooMany();
  const items = await toGiftItems(wid, found);
  return workbook(
    "Gifts",
    [
      { header: "Recorded on", width: 14, kind: "date" },
      { header: "Giver", width: 28 },
      { header: "Cash (₹)", width: 18, kind: "rupees" },
      { header: "Item", width: 32 },
      { header: "Event", width: 22 },
      { header: "Return gift", width: 32 },
      { header: "Return gift done", width: 18 },
      { header: "Note", width: 40 },
    ],
    items.map((g) => [
      // The day in India on which it was recorded.
      day(todayIST(new Date(g.createdAt))),
      text(g.giverName),
      g.cashPaise ? paiseToRupees(g.cashPaise) : null,
      text(g.itemDescription),
      text(g.eventName),
      text(g.returnGift),
      g.returnGiftDone ? "Yes" : "No",
      text(g.note),
    ]),
    items.reduce((sum, g) => sum + (g.cashPaise ?? 0), 0),
  );
}

/** The download answer, named "make-my-marriage-<what>-YYYY-MM-DD.xlsx". */
export function xlsxResponse(
  bytes: Uint8Array<ArrayBuffer>,
  what: "expenses" | "gifts" | "vendors",
) {
  return new NextResponse(bytes, {
    headers: {
      "Content-Type": XLSX_TYPE,
      "Content-Disposition": `attachment; filename="make-my-marriage-${what}-${todayIST()}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
