import { describe, expect, it } from "vitest";
import { rupeesToPaise } from "@/lib/money";
import { AMOUNT_MESSAGE } from "@/modules/money/schema";
import {
  amountError,
  amountToPaise,
  barRows,
  clearFilter,
  deleteSummaryLine,
  emptyForm,
  expenseFiltersToQuery,
  exportPath,
  filterChips,
  forLabel,
  formFromExpense,
  hasAnyVendor,
  listQuery,
  NO_FILTERS,
  paiseToInput,
  parseExpenseFilters,
  toPayload,
  totalLabel,
  validateExpenseForm,
} from "@/modules/money/format";
import type { ExpenseItem } from "@/modules/money/types";

const today = "2026-12-07";
const valid = {
  ...emptyForm(today),
  amount: "1,20,000",
  category: "decoration",
  paidBy: "Radha's father",
  mode: "upi" as const,
};

const expense: ExpenseItem = {
  id: "a".repeat(24),
  amountPaise: 12000000,
  date: "2026-12-02",
  category: "decoration",
  paidBy: "Radha's father",
  mode: "bank_transfer",
  note: "Mandap decoration\nsecond line",
  hasReceipt: false,
  createdBy: { id: "b".repeat(24), name: "Leela" },
};

describe("paise conversion", () => {
  it("turns what is typed into whole paise without rounding errors", () => {
    expect(amountToPaise("1,20,000")).toBe(12000000);
    expect(amountToPaise("₹ 80000.50")).toBe(8000050);
    expect(amountToPaise("0.1")).toBe(10);
    expect(amountToPaise("19.99")).toBe(1999);
    expect(rupeesToPaise("0.29")).toBe(29);
  });

  it("rejects zero, empty, more than two decimals, junk and too much", () => {
    expect(amountError("")).toBe("Enter the amount.");
    expect(amountError("0")).toBe("Enter an amount greater than zero.");
    expect(amountError("0.00")).toBe("Enter an amount greater than zero.");
    expect(amountError("1.234")).toBe("Use at most 2 decimals.");
    // Commas are digit grouping only; no stray commas or spaces inside the number.
    for (const bad of ["1,2,3", "5 0 0", "12,34", "1,2345", ",500", "500,", "1,000,00"]) {
      expect(amountError(bad), bad).toBe(AMOUNT_MESSAGE);
    }
    for (const good of ["80,000", "8,00,000", "1,20,000.50", "₹ 5,000", " 250 ", "1,000,000"]) {
      expect(amountError(good), good).toBeUndefined();
    }
    expect(amountError("12abc")).toMatch(/Enter an amount from/);
    expect(amountError("-5")).toMatch(/Enter an amount from/);
    expect(amountError("1e5")).toMatch(/Enter an amount from/);
    expect(amountError("1000000001")).toMatch(/Enter an amount from/); // over ₹100 crore
    expect(amountError("1000000000")).toBeUndefined(); // exactly ₹100 crore
    expect(amountToPaise("0")).toBeNull();
  });

  it("shows paise back the way the box takes them", () => {
    expect(paiseToInput(12000000)).toBe("1,20,000");
    expect(paiseToInput(12050)).toBe("120.50");
    expect(amountToPaise(paiseToInput(12050))).toBe(12050);
  });
});

describe("form validation", () => {
  it("accepts a complete form", () => {
    expect(validateExpenseForm(valid)).toEqual({});
  });

  it("refuses a zero amount, three decimals and a missing category, each on its own field", () => {
    expect(validateExpenseForm({ ...valid, amount: "0" })).toEqual({
      amount: "Enter an amount greater than zero.",
    });
    expect(validateExpenseForm({ ...valid, amount: "5.123" })).toEqual({
      amount: "Use at most 2 decimals.",
    });
    expect(validateExpenseForm({ ...valid, category: "" })).toEqual({
      category: "Choose a category.",
    });
    expect(validateExpenseForm({ ...valid, category: "weddings" }).category).toMatch(/listed/);
  });

  it("refuses a missing payer or payment mode and a date out of range", () => {
    const errors = validateExpenseForm({ ...valid, paidBy: "  ", mode: "", date: "1999-01-01" });
    expect(errors.paidBy).toBe("Enter who paid.");
    expect(errors.mode).toBe("Choose how it was paid.");
    expect(errors.date).toMatch(/last five years/);
  });

  it("reports every problem at once", () => {
    expect(Object.keys(validateExpenseForm(emptyForm(today))).sort()).toEqual([
      "amount",
      "category",
      "mode",
      "paidBy",
    ]);
  });
});

describe("the request body", () => {
  it("leaves empty optional fields and the vendor out when adding", () => {
    const body = toPayload(valid, false);
    expect(body).not.toHaveProperty("vendorId");
    expect(JSON.parse(JSON.stringify(body))).toEqual({
      amountPaise: 12000000,
      date: today,
      category: "decoration",
      paidBy: "Radha's father",
      mode: "upi",
    });
  });

  it("clears an emptied optional field with null when editing", () => {
    const body = toPayload({ ...valid, eventId: "", note: "  " }, true);
    expect(body.eventId).toBeNull();
    expect(body.note).toBeNull();
    // "No vendor" is sent as null, which clears one; a chosen vendor is sent as its id.
    expect(body.vendorId).toBeNull();
    expect(toPayload({ ...valid, vendorId: "v".repeat(24) }, false).vendorId).toBe("v".repeat(24));
  });

  it("round-trips an expense through the form", () => {
    const body = toPayload(formFromExpense({ ...expense, eventId: "c".repeat(24) }), true);
    expect(body.amountPaise).toBe(expense.amountPaise);
    expect(body.eventId).toBe("c".repeat(24));
  });
});

describe("filters in the address bar", () => {
  it("round-trips through the query string", () => {
    const filters = {
      q: "father",
      category: "catering" as const,
      eventId: "d".repeat(24),
      mode: "upi" as const,
      paidBy: "Radha",
      from: "2026-10-01",
      to: "2026-12-31",
      page: 3,
    };
    const qs = expenseFiltersToQuery(filters);
    expect(parseExpenseFilters(new URLSearchParams(qs))).toEqual(filters);
  });

  it("ignores broken values and an end date before the start", () => {
    const parsed = parseExpenseFilters(
      new URLSearchParams(
        "category=nope&mode=x&event=zzz&from=2026-12-31&to=2026-01-01&page=-4&q=%00hi",
      ),
    );
    expect(parsed).toEqual({ q: "hi", from: "2026-12-31", page: 1 });
  });

  it("ignores dates that look right but do not exist", () => {
    const parsed = parseExpenseFilters(new URLSearchParams("from=2027-02-30&to=2027-13-01"));
    expect(parsed).toEqual({ q: "", page: 1 });
  });

  it("sends the API's names and always limits the page", () => {
    const qs = new URLSearchParams(
      listQuery({ ...NO_FILTERS, eventId: "d".repeat(24), category: "venue" }, "cur"),
    );
    expect(qs.get("eventId")).toBe("d".repeat(24));
    expect(qs.get("category")).toBe("venue");
    expect(qs.get("limit")).toBe("25");
    expect(qs.get("cursor")).toBe("cur");
    expect(exportPath(NO_FILTERS)).toBe("/api/expenses/export");
    expect(exportPath({ ...NO_FILTERS, mode: "cash" })).toBe("/api/expenses/export?mode=cash");
  });

  it("makes one chip per active filter and removes one at a time", () => {
    const events = [{ id: "d".repeat(24), name: "Haldi" }];
    const f = { ...NO_FILTERS, category: "venue" as const, eventId: "d".repeat(24), page: 4 };
    expect(filterChips(f, events).map((c) => c.label)).toEqual(["Category: Venue", "Event: Haldi"]);
    const without = clearFilter(f, "category");
    expect(without).toEqual({ q: "", eventId: "d".repeat(24), page: 1 });
    expect(filterChips(NO_FILTERS, events)).toEqual([]);
  });
});

describe("the breakdown bars", () => {
  const read = (r: { name: string; paise: number }) => ({ key: r.name, ...r });

  it("scales every bar to the largest line and shows only the top six", () => {
    const rows = Array.from({ length: 8 }, (_, i) => ({
      name: `L${i}`,
      paise: 800000 - i * 100000,
    }));
    const bars = barRows(rows, read);
    expect(bars).toHaveLength(6);
    expect(bars[0]!.percent).toBe(100);
    expect(bars[1]!.percent).toBe(88); // 700000 / 800000
    expect(bars[0]!.amount).toBe("₹8,000");
  });

  it("formats in Indian grouping and gives a tiny amount a visible sliver", () => {
    const bars = barRows(
      [
        { name: "Big", paise: 125000000 },
        { name: "Tiny", paise: 100 },
      ],
      read,
    );
    expect(bars[0]!.amount).toBe("₹12,50,000");
    expect(bars[1]!.percent).toBe(2);
  });

  it("is empty-safe", () => {
    expect(barRows([], read)).toEqual([]);
    expect(barRows([{ name: "Zero", paise: 0 }], read)[0]!.percent).toBe(0);
  });
});

describe("table text", () => {
  it("says General for an expense with no event", () => {
    expect(forLabel({})).toBe("General");
    expect(forLabel({ eventName: "Haldi" })).toBe("Haldi");
  });

  it("knows when any row has a vendor", () => {
    expect(hasAnyVendor([{}, {}])).toBe(false);
    expect(hasAnyVendor([{}, { vendorId: "x" }])).toBe(true);
  });

  it("labels the total honestly", () => {
    expect(totalLabel(false)).toBe("Total of all expenses");
    expect(totalLabel(true)).toBe("Total of the rows matching these filters");
  });

  it("describes what a delete removes", () => {
    expect(deleteSummaryLine(expense)).toBe(
      "Mandap decoration, ₹1,20,000 on 2 Dec 2026 will be removed from the log. This can't be undone.",
    );
    expect(deleteSummaryLine({ ...expense, note: undefined })).toMatch(/^Decoration, ₹1,20,000/);
  });
});
