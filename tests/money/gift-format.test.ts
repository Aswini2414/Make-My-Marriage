import { describe, expect, it } from "vitest";
import {
  clearGiftFilter,
  dropUnknownGiftEvent,
  emptyGiftForm,
  formFromGift,
  GIVER_MESSAGE,
  type GiftFormValues,
  giftDeleteLine,
  giftExportPath,
  giftFilterChips,
  giftFiltersToQuery,
  giftLabel,
  giftListQuery,
  hasActiveGiftFilters,
  NO_GIFT_FILTERS,
  NOTHING_GIVEN_MESSAGE,
  parseGiftFilters,
  pendingLine,
  RETURN_GIFT_MESSAGE,
  returnState,
  sameGiftForm,
  toGiftPayload,
  validateGiftForm,
} from "@/modules/money/giftFormat";
import { AMOUNT_MESSAGE } from "@/modules/money/schema";
import type { GiftItem } from "@/modules/money/types";

const EVENT = "e".repeat(24);
const params = (q: string) => new URLSearchParams(q);

const gift = (extra: Partial<GiftItem> = {}): GiftItem => ({
  id: "a".repeat(24),
  giverName: "Meena Reddy",
  cashPaise: 2510000,
  returnGiftDone: false,
  createdAt: "2027-01-20T10:00:00.000Z",
  ...extra,
});

const form = (extra: Partial<GiftFormValues> = {}): GiftFormValues => ({
  ...emptyGiftForm(),
  giver: "Meena Reddy",
  amount: "25,100",
  ...extra,
});

describe("gift filters in the address bar", () => {
  it("reads every filter, and ignores what is broken", () => {
    expect(
      parseGiftFilters(params(`q=lamp&event=${EVENT}&type=item&return=pending&page=3`)),
    ).toEqual({ q: "lamp", eventId: EVENT, type: "item", returnGift: "pending", page: 3 });
    expect(parseGiftFilters(params("event=nope&type=gold&return=maybe&page=0"))).toEqual({
      q: "",
      page: 1,
    });
    expect(parseGiftFilters(params("q=a%00b%09c")).q).not.toMatch(/[\u0000\u0009]/);
  });

  it("round-trips through the query string", () => {
    const f = {
      q: "lamp",
      eventId: EVENT,
      type: "cash" as const,
      returnGift: "done" as const,
      page: 2,
    };
    expect(parseGiftFilters(params(giftFiltersToQuery(f)))).toEqual(f);
    expect(giftFiltersToQuery(NO_GIFT_FILTERS)).toBe("");
  });

  it("drops an event that is no longer the wedding's", () => {
    const f = { ...NO_GIFT_FILTERS, eventId: EVENT };
    expect(dropUnknownGiftEvent(f, [{ id: "z".repeat(24) }])).toEqual(NO_GIFT_FILTERS);
    expect(dropUnknownGiftEvent(f, [{ id: EVENT }])).toBe(f);
  });

  it("asks the API with its own names, 25 at a time", () => {
    const f = {
      q: "x",
      eventId: EVENT,
      type: "cash" as const,
      returnGift: "pending" as const,
      page: 4,
    };
    const q = new URLSearchParams(giftListQuery(f, "CUR"));
    expect(Object.fromEntries(q)).toEqual({
      q: "x",
      eventId: EVENT,
      type: "cash",
      returnGiftDone: "false",
      limit: "25",
      cursor: "CUR",
    });
    expect(
      new URLSearchParams(giftListQuery({ ...f, returnGift: "done" })).get("returnGiftDone"),
    ).toBe("true");
    expect(giftExportPath(f)).toBe(
      `/api/gifts/export?q=x&eventId=${EVENT}&type=cash&returnGiftDone=false`,
    );
    expect(giftExportPath(NO_GIFT_FILTERS)).toBe("/api/gifts/export");
  });

  it("has a chip for each active filter, and clears one at a time", () => {
    const f = {
      q: "lamp",
      eventId: EVENT,
      type: "item" as const,
      returnGift: "pending" as const,
      page: 2,
    };
    expect(hasActiveGiftFilters(f)).toBe(true);
    expect(hasActiveGiftFilters(NO_GIFT_FILTERS)).toBe(false);
    expect(giftFilterChips(f, [{ id: EVENT, name: "Haldi" }]).map((c) => c.label)).toEqual([
      "Search: lamp",
      "Event: Haldi",
      "Type: Item",
      "Return gift: Pending",
    ]);
    expect(clearGiftFilter(f, "returnGift")).toEqual({
      q: "lamp",
      eventId: EVENT,
      type: "item",
      page: 1,
    });
    expect(clearGiftFilter(f, "q").q).toBe("");
  });

  it("words the pending line for none, one and many", () => {
    expect(pendingLine(0)).toBe("No return gifts are waiting to be given");
    expect(pendingLine(1)).toBe("1 return gift is still to be given");
    expect(pendingLine(1200)).toBe("1,200 return gifts are still to be given");
  });
});

describe("gift table cells", () => {
  it("shows cash, an item, or both", () => {
    expect(giftLabel({ cashPaise: 2510000 })).toBe("₹25,100");
    expect(giftLabel({ itemDescription: "Silver lamp" })).toBe("Silver lamp");
    expect(giftLabel({ cashPaise: 210000, itemDescription: "Tea set" })).toBe("₹2,100 · Tea set");
  });

  it("is blank when no return gift is planned", () => {
    expect(returnState({ returnGiftDone: false })).toBe("none");
    expect(returnState({ returnGift: "Box", returnGiftDone: false })).toBe("pending");
    expect(returnState({ returnGift: "Box", returnGiftDone: true })).toBe("done");
  });

  it("names the gift in the delete line", () => {
    expect(giftDeleteLine({ giverName: "Meena Reddy" })).toBe(
      "The gift from Meena Reddy will be removed from the log. This can't be undone.",
    );
  });
});

describe("validateGiftForm", () => {
  it("passes a complete cash gift and a complete item gift", () => {
    expect(validateGiftForm(form())).toEqual({});
    expect(validateGiftForm(form({ type: "item", amount: "", item: "Silver lamp" }))).toEqual({});
  });

  it("asks who gave it", () => {
    expect(validateGiftForm(form({ giver: "  " })).giver).toBe(GIVER_MESSAGE);
  });

  it("asks for an amount or a description, by gift type", () => {
    expect(validateGiftForm(form({ amount: "" })).amount).toBe(NOTHING_GIVEN_MESSAGE);
    expect(validateGiftForm(form({ type: "item", amount: "", item: " " })).item).toBe(
      NOTHING_GIVEN_MESSAGE,
    );
    // The hidden half is never checked: an old amount does not matter on an Item gift.
    expect(validateGiftForm(form({ type: "item", amount: "abc", item: "Lamp" }))).toEqual({});
  });

  it("refuses zero, more than two decimals and junk amounts", () => {
    expect(validateGiftForm(form({ amount: "0" })).amount).toBe(
      "Enter an amount greater than zero.",
    );
    expect(validateGiftForm(form({ amount: "10.123" })).amount).toBe("Use at most 2 decimals.");
    expect(validateGiftForm(form({ amount: "1,2,3" })).amount).toBe(AMOUNT_MESSAGE);
  });

  it("needs the return gift's text when the switch is on", () => {
    expect(validateGiftForm(form({ returnOn: true })).returnGift).toBe(RETURN_GIFT_MESSAGE);
    expect(validateGiftForm(form({ returnOn: true, returnGift: "Saree" }))).toEqual({});
    expect(validateGiftForm(form({ returnOn: false, returnGift: "" }))).toEqual({});
  });

  it("applies the server's length rules", () => {
    expect(validateGiftForm(form({ note: "x".repeat(501) })).note).toMatch(/at most 500/);
    expect(validateGiftForm(form({ giver: "x".repeat(101) })).giver).toMatch(/at most 100/);
  });
});

describe("toGiftPayload", () => {
  it("adds a typed name with cash, and leaves empty optional fields out", () => {
    expect(toGiftPayload(form({ giver: " Venkat Rao " }))).toEqual({
      giverName: "Venkat Rao",
      guestId: undefined,
      cashPaise: 2510000,
      itemDescription: undefined,
      eventId: undefined,
      returnGift: undefined,
      returnGiftDone: false,
      note: undefined,
    });
  });

  it("sends the guest link with the copied name", () => {
    const body = toGiftPayload(form({ guestId: "g".repeat(24), eventId: EVENT }));
    expect(body).toMatchObject({
      giverName: "Meena Reddy",
      guestId: "g".repeat(24),
      eventId: EVENT,
    });
  });

  it("sends an item without cash", () => {
    const body = toGiftPayload(form({ type: "item", amount: "", item: " Silver lamp " }));
    expect(body.cashPaise).toBeUndefined();
    expect(body.itemDescription).toBe("Silver lamp");
  });

  it("only marks a return gift done when one is written down", () => {
    const on = toGiftPayload(form({ returnOn: true, returnGift: " Saree ", handedOver: true }));
    expect(on).toMatchObject({ returnGift: "Saree", returnGiftDone: true });
    const off = toGiftPayload(form({ returnOn: false, returnGift: "Saree", handedOver: true }));
    expect(off.returnGift).toBeUndefined();
    expect(off.returnGiftDone).toBe(false);
  });

  it("clears with null when editing", () => {
    const original = gift({ guestId: "g".repeat(24), returnGift: "Box", note: "Hello" });
    const body = toGiftPayload(
      form({ guestId: "", note: "", returnOn: false, returnGift: "", handedOver: false }),
      original,
    );
    expect(body).toMatchObject({
      guestId: null,
      eventId: null,
      note: null,
      returnGift: null,
      returnGiftDone: false,
      itemDescription: null,
    });
  });

  it("switching from cash to item clears the cash, and back clears the item", () => {
    const cashGift = gift();
    const toItem = toGiftPayload(form({ type: "item", item: "Lamp" }), cashGift);
    expect(toItem).toMatchObject({ cashPaise: null, itemDescription: "Lamp" });
    const itemGift = gift({ cashPaise: undefined, itemDescription: "Lamp" });
    const toCash = toGiftPayload(form({ type: "cash", item: "Lamp" }), itemGift);
    expect(toCash).toMatchObject({ cashPaise: 2510000, itemDescription: null });
  });

  it("a gift with both keeps its item while it stays on cash", () => {
    const both = gift({ itemDescription: "Tea set" });
    expect(formFromGift(both)).toMatchObject({ type: "cash", item: "Tea set", amount: "25,100" });
    const body = toGiftPayload(formFromGift(both), both);
    expect(body.itemDescription).toBeUndefined();
    expect(body.cashPaise).toBe(2510000);
  });
});

describe("the form", () => {
  it("opens an item gift on Item, with its return gift", () => {
    const f = formFromGift(
      gift({
        cashPaise: undefined,
        itemDescription: "Lamp",
        returnGift: "Box",
        returnGiftDone: true,
      }),
    );
    expect(f).toMatchObject({
      type: "item",
      item: "Lamp",
      returnOn: true,
      returnGift: "Box",
      handedOver: true,
    });
  });

  it("notices a change", () => {
    const a = form();
    expect(sameGiftForm(a, { ...a, giver: " Meena Reddy " })).toBe(true);
    expect(sameGiftForm(a, { ...a, handedOver: true })).toBe(false);
    expect(sameGiftForm(a, { ...a, guestId: "g".repeat(24) })).toBe(false);
  });
});
