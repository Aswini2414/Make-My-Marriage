import { describe, expect, it } from "vitest";
import {
  clearFilter,
  deleteLine,
  emptyForm,
  exportPath,
  filterChips,
  formFromVendor,
  hasActiveFilters,
  listPath,
  mapServerFields,
  moneyState,
  NO_FILTERS,
  pageOf,
  parseVendorFilters,
  sameForm,
  sharedRemovalLine,
  toPayload,
  validateVendorForm,
  vendorFiltersToQuery,
} from "@/modules/vendors/format";
import { MAX_CITY, vendorFilters } from "@/modules/vendors/schema";
import type { VendorItem } from "@/modules/vendors/types";

const params = (s: string) => new URLSearchParams(s);
const valid = { ...emptyForm(), name: "Pixel & Frame", category: "photography", city: "Hyderabad" };

describe("filters in the address bar", () => {
  it("reads known values and ignores unknown ones", () => {
    expect(
      parseVendorFilters(params("q=pix&status=booked&category=photography&city=hyderabad&page=3")),
    ).toEqual({ q: "pix", status: "booked", category: "photography", city: "Hyderabad", page: 3 });
    expect(parseVendorFilters(params("status=maybe&category=dragons&page=-2"))).toEqual({
      q: "",
      page: 1,
    });
  });

  it("drops a city or search the list's rules would refuse, instead of failing the page", () => {
    // Lower-casing "İ" gives two characters, so a full-length city grows past the limit.
    const long = "\u0130".repeat(MAX_CITY);
    expect(parseVendorFilters(params(`city=${encodeURIComponent(long)}`))).toEqual({
      q: "",
      page: 1,
    });
    // Every value it keeps passes the API's own filter rules.
    for (const query of ["city=Pune%01", "q=a%00b", "city=%00", "q=pix&city=new%20%20delhi"]) {
      const kept = parseVendorFilters(params(query));
      expect(vendorFilters.safeParse({ q: kept.q, city: kept.city }).success, query).toBe(true);
    }
    expect(parseVendorFilters(params("city=new%20%20delhi")).city).toBe("New Delhi");
  });

  it("writes only what is set, and the API request has no page", () => {
    const f = { q: "pix", status: "booked" as const, city: "Hyderabad", page: 2 };
    expect(vendorFiltersToQuery(f)).toBe("q=pix&status=booked&city=Hyderabad&page=2");
    expect(listPath(f)).toBe("/api/vendors?q=pix&status=booked&city=Hyderabad");
    expect(exportPath(f)).toBe("/api/vendors/export?q=pix&status=booked&city=Hyderabad");
    expect(listPath(NO_FILTERS)).toBe("/api/vendors");
    expect(hasActiveFilters(NO_FILTERS)).toBe(false);
    expect(hasActiveFilters(f)).toBe(true);
  });

  it("makes a chip for each filter and clears one at a time", () => {
    const f = { q: "pix", status: "booked" as const, category: "photography" as const, page: 2 };
    expect(filterChips(f).map((c) => c.label)).toEqual([
      "Search: pix",
      "Status: Booked",
      "Category: Photography",
    ]);
    expect(clearFilter(f, "status")).toEqual({ q: "pix", category: "photography", page: 1 });
    expect(clearFilter(f, "q").q).toBe("");
  });

  it("cuts the list into pages of 25, and the page past the end is the last", () => {
    const items = Array.from({ length: 52 }, (_, i) => i);
    expect(pageOf(items, 1).rows).toHaveLength(25);
    expect(pageOf(items, 3).rows).toEqual([50, 51]);
    expect(pageOf(items, 9)).toMatchObject({ page: 3, pages: 3 });
    expect(pageOf([], 4)).toMatchObject({ rows: [], page: 1, pages: 1 });
  });
});

describe("the add and edit form", () => {
  it("needs a name, a category and a city, in the muted wording", () => {
    const errors = validateVendorForm(emptyForm());
    expect(errors.name).toBe("Enter the vendor's name.");
    expect(errors.category).toBe("Choose a category.");
    expect(errors.city).toBe("Enter the city.");
    expect(validateVendorForm(valid)).toEqual({});
  });

  it("refuses links that do not start with https:// and never adds it for the user", () => {
    const message = "Enter a full web address starting with https://.";
    for (const websiteLink of ["pixelframe.in", "http://pixelframe.in", "javascript:alert(1)"]) {
      expect(validateVendorForm({ ...valid, websiteLink }).websiteLink, websiteLink).toBe(message);
    }
    expect(validateVendorForm({ ...valid, websiteLink: "https://pixelframe.in" })).toEqual({});
    expect(toPayload({ ...valid, websiteLink: "pixelframe.in" }, false).websiteLink).toBe(
      "pixelframe.in",
    );
  });

  it("takes only Google Maps addresses for the map link", () => {
    expect(validateVendorForm({ ...valid, mapsLink: "https://example.com/maps" }).mapsLink).toMatch(
      /Google Maps link/,
    );
    expect(validateVendorForm({ ...valid, mapsLink: "https://maps.app.goo.gl/abc" })).toEqual({});
  });

  it("checks the quote: not zero, at most two decimals, within range", () => {
    const q = (quote: string) => validateVendorForm({ ...valid, quote }).quote;
    expect(q("")).toBeUndefined();
    expect(q("2,40,000")).toBeUndefined();
    expect(q("0")).toBe("Enter an amount greater than zero.");
    expect(q("100.555")).toBe("Use at most 2 decimals.");
    expect(q("abc")).toMatch(/Enter an amount/);
    expect(q("1000000001")).toMatch(/Enter an amount/);
  });

  it("checks phone, email and the quote note length", () => {
    expect(validateVendorForm({ ...valid, phone: "12" }).phone).toMatch(/phone number/);
    expect(validateVendorForm({ ...valid, email: "nope" }).email).toMatch(/email/);
    expect(validateVendorForm({ ...valid, quoteNote: "x".repeat(201) }).quoteNote).toMatch(/200/);
  });

  it("wants a phone or a map link before sharing", () => {
    expect(validateVendorForm({ ...valid, share: true }).sharedWithCommunity).toMatch(
      /phone number or a Google Maps link/,
    );
    expect(validateVendorForm({ ...valid, share: true, phone: "9848012345" })).toEqual({});
  });

  it("leaves empty fields out when adding, and sends null to clear them when editing", () => {
    const add = JSON.parse(JSON.stringify(toPayload({ ...valid, share: true }, false)));
    expect(add).toEqual({
      name: "Pixel & Frame",
      category: "photography",
      city: "Hyderabad",
      status: "shortlisted",
      eventIds: [],
      sharedWithCommunity: true,
    });
    const edit = toPayload({ ...valid, quote: "" }, true);
    expect(edit.quotePaise).toBeNull();
    expect(edit.phone).toBeNull();
    expect(toPayload({ ...valid, quote: "2,40,000" }, false).quotePaise).toBe(24_000_000);
  });

  it("round-trips a vendor and notices changes", () => {
    const vendor: VendorItem = {
      id: "a".repeat(24),
      name: "Pixel & Frame",
      category: "photography",
      city: "Hyderabad",
      status: "booked",
      quotePaise: 24_000_000,
      eventIds: ["b".repeat(24), "c".repeat(24)],
      eventNames: ["Haldi", "Mehendi"],
      sharedWithCommunity: true,
      paidPaise: 0,
    };
    const form = formFromVendor(vendor);
    expect(form.quote).toBe("2,40,000");
    expect(form.share).toBe(true);
    expect(sameForm(form, { ...form, eventIds: [...form.eventIds].reverse() })).toBe(true);
    expect(sameForm(form, { ...form, status: "rejected" })).toBe(false);
  });

  it("renames the server's quotePaise field to the form's quote", () => {
    expect(mapServerFields({ quotePaise: "Bad", name: "x" })).toEqual({ quote: "Bad", name: "x" });
  });
});

describe("money on the detail page", () => {
  it("has no bar without a quote", () => {
    expect(moneyState(undefined, 500_000)).toEqual({ kind: "none", paidPaise: 500_000 });
  });
  it("is partly paid: left to pay and a bar", () => {
    expect(moneyState(24_000_000, 12_000_000)).toMatchObject({
      kind: "open",
      leftPaise: 12_000_000,
      percent: 50,
    });
  });
  it("is paid up exactly", () => {
    expect(moneyState(100, 100)).toMatchObject({ kind: "paidUp", leftPaise: 0, percent: 100 });
  });
  it("is overpaid: how much more, never negative", () => {
    expect(moneyState(10_000, 12_500)).toEqual({
      kind: "over",
      quotePaise: 10_000,
      paidPaise: 12_500,
      overPaise: 2_500,
    });
  });
});

describe("the delete wording", () => {
  it("says what stays in Money", () => {
    expect(deleteLine({ name: "Pixel & Frame" })).toBe(
      "Pixel & Frame will be removed. Expenses you recorded for them stay in Money.",
    );
  });
  it("adds the shared line only when no other couple shares the business", () => {
    const line = "It will also be removed from the shared list for other couples.";
    expect(sharedRemovalLine({ sharedWithCommunity: true, otherCouplesShare: false })).toBe(line);
    expect(
      sharedRemovalLine({ sharedWithCommunity: true, otherCouplesShare: true }),
    ).toBeUndefined();
    expect(sharedRemovalLine({ sharedWithCommunity: false })).toBeUndefined();
  });
});
