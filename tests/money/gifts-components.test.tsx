// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ExportButton } from "@/components/money/ExportButton";
import { GiftDrawer } from "@/components/money/gifts/GiftDrawer";
import { GiftFilters } from "@/components/money/gifts/GiftFilters";
import { GiftCards, GiftTable } from "@/components/money/gifts/GiftRows";
import { GiftsEmpty } from "@/components/money/gifts/GiftsEmpty";
import { GiftSummaryCards } from "@/components/money/gifts/GiftSummaryCards";
import { GiftsView } from "@/components/money/gifts/GiftsView";
import { NO_GIFT_FILTERS } from "@/modules/money/giftFormat";
import type { GiftItem, GiftList, GiftSummary } from "@/modules/money/types";

// Component tests for the Gifts tab. The API is a fake `fetch`: no network, no database.

// Like Next: the search params follow the address bar, which the page itself writes to.
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

const EVENT = "e".repeat(24);
const GUEST = "g".repeat(24);
const events = [
  { id: EVENT, name: "Haldi" },
  { id: "f".repeat(24), name: "Reception" },
];

const summary: GiftSummary = {
  totalCashPaise: 73550000,
  giftCount: 142,
  itemCount: 40,
  returnGiftsDone: 96,
  returnGiftsPending: 46,
};
const emptySummary: GiftSummary = {
  totalCashPaise: 0,
  giftCount: 0,
  itemCount: 0,
  returnGiftsDone: 0,
  returnGiftsPending: 0,
};

const gift = (extra: Partial<GiftItem> = {}): GiftItem => ({
  id: "a".repeat(24),
  giverName: "Meena Reddy",
  cashPaise: 2510000,
  returnGiftDone: false,
  note: "Blessings from Hyderabad",
  createdAt: "2027-01-20T10:00:00.000Z",
  ...extra,
});

const list = (items: GiftItem[], extra: Partial<GiftList> = {}): GiftList => ({
  items,
  totalCashPaise: items.reduce((sum, g) => sum + (g.cashPaise ?? 0), 0),
  count: items.length,
  ...extra,
});

const reply = (status: number, body: unknown, headers: Record<string, string> = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: new Headers({ "content-type": "application/json", ...headers }),
  json: async () => body,
  blob: async () => new Blob(["x"]),
});

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

/** The bodies of every request sent to a path, in order. */
const sentTo = (path: string, method: string) =>
  fetchMock.mock.calls
    .filter(([url, init]) => String(url).startsWith(path) && (init?.method ?? "GET") === method)
    .map(([, init]) => (init?.body ? JSON.parse(init.body as string) : undefined));

/** Answers guest searches with these guests and every other request with `other`. */
function answer(
  guests: { id: string; name: string; household?: string }[],
  other = reply(201, {}),
) {
  fetchMock.mockImplementation(async (url: string) =>
    String(url).startsWith("/api/guests")
      ? reply(200, { items: guests, total: guests.length })
      : other,
  );
}

/** What the page's reloads get back: the summary, an empty list, a quiet delete. */
const afterChange = async (url: string) =>
  String(url).startsWith("/api/gifts/summary") ? reply(200, summary) : reply(200, list([]));

describe("GiftSummaryCards", () => {
  it("shows the four numbers with Indian grouping", () => {
    render(<GiftSummaryCards summary={summary} />);
    expect(screen.getByText("Cash received").nextSibling).toHaveTextContent("₹7,35,500");
    expect(screen.getByText("Gifts logged").nextSibling).toHaveTextContent("142");
    expect(screen.getByText("Return gifts given").nextSibling).toHaveTextContent("96");
    expect(screen.getByText("Return gifts pending").nextSibling).toHaveTextContent("46");
  });

  it("shows zeros calmly", () => {
    render(<GiftSummaryCards summary={emptySummary} />);
    expect(screen.getByText("Cash received").nextSibling).toHaveTextContent("₹0");
    expect(screen.getByText("Return gifts pending").nextSibling).toHaveTextContent("0");
  });
});

describe("the gift rows", () => {
  const rows = [
    gift({ guestId: GUEST, returnGift: "Box", returnGiftDone: true }),
    gift({
      id: "b".repeat(24),
      giverName: "Venkat Rao",
      cashPaise: undefined,
      itemDescription: "Silver lamp",
      eventId: EVENT,
      eventName: "Haldi",
      returnGift: "Box",
    }),
    gift({
      id: "c".repeat(24),
      giverName: "Gopal",
      cashPaise: 210000,
      itemDescription: "Tea set",
      note: undefined,
    }),
  ];

  it("shows the guest-list chip only for a linked giver", () => {
    render(<GiftTable items={rows} onEdit={() => {}} />);
    const [meena, venkat] = screen.getAllByRole("row").slice(1);
    expect(within(meena!).getByText("From guest list")).toBeInTheDocument();
    expect(within(venkat!).queryByText("From guest list")).not.toBeInTheDocument();
  });

  it("shows Given, Pending, or nothing when no return gift is planned", () => {
    render(<GiftTable items={rows} onEdit={() => {}} />);
    const [given, pending, none] = screen.getAllByRole("row").slice(1);
    expect(within(given!).getByText("Given")).toBeInTheDocument();
    expect(within(pending!).getByText("Pending")).toBeInTheDocument();
    expect(within(none!).queryByText(/Given|Pending/)).not.toBeInTheDocument();
  });

  it("shows cash, an item, or both, and the event or General", () => {
    render(<GiftTable items={rows} onEdit={() => {}} />);
    const [meena, venkat, gopal] = screen.getAllByRole("row").slice(1);
    expect(within(meena!).getByText("₹25,100")).toBeInTheDocument();
    expect(within(meena!).getByText("General")).toBeInTheDocument();
    expect(within(venkat!).getByText("Silver lamp")).toBeInTheDocument();
    expect(within(venkat!).getByText("Haldi")).toBeInTheDocument();
    expect(within(gopal!).getByText("₹2,100 · Tea set")).toBeInTheDocument();
  });

  it("opens the gift from Edit, in the table and in the cards", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    render(
      <>
        <GiftTable items={rows} onEdit={onEdit} />
        <GiftCards items={rows} onEdit={onEdit} />
      </>,
    );
    const edits = screen.getAllByRole("button", { name: /Edit gift from Meena Reddy/ });
    await user.click(edits[0]!);
    await user.click(edits[1]!);
    expect(onEdit).toHaveBeenCalledTimes(2);
    expect(onEdit).toHaveBeenCalledWith(rows[0]);
  });
});

describe("GiftFilters", () => {
  const props = {
    query: "",
    events,
    matching: 12,
    onQuery: vi.fn(),
    onChange: vi.fn(),
    onRemove: vi.fn(),
    onClear: vi.fn(),
  };

  it("has no chips while nothing is filtered", () => {
    render(<GiftFilters {...props} filters={NO_GIFT_FILTERS} />);
    expect(screen.queryByText("Clear filters")).not.toBeInTheDocument();
    expect(screen.getByRole("searchbox", { name: "Search by giver or note" })).toBeInTheDocument();
  });

  it("sends a changed filter up", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<GiftFilters {...props} onChange={onChange} filters={NO_GIFT_FILTERS} />);
    await user.selectOptions(screen.getByLabelText("Type"), "cash");
    expect(onChange).toHaveBeenLastCalledWith({ type: "cash" });
    await user.selectOptions(screen.getByLabelText("Return gift"), "pending");
    expect(onChange).toHaveBeenLastCalledWith({ returnGift: "pending" });
    await user.selectOptions(screen.getByLabelText("Event"), EVENT);
    expect(onChange).toHaveBeenLastCalledWith({ eventId: EVENT });
  });

  it("shows a chip for each filter, removes one, and clears all", async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();
    const onClear = vi.fn();
    render(
      <GiftFilters
        {...props}
        onRemove={onRemove}
        onClear={onClear}
        filters={{ q: "lamp", type: "item", eventId: EVENT, page: 1 }}
      />,
    );
    expect(screen.getByText("Search: lamp")).toBeInTheDocument();
    expect(screen.getByText("Type: Item")).toBeInTheDocument();
    expect(screen.getByText("Event: Haldi")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remove filter Type: Item" }));
    expect(onRemove).toHaveBeenCalledWith("type");
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(onClear).toHaveBeenCalled();
  });

  it("says how many return gifts are still to be given while Pending is on", () => {
    const pending = { q: "", returnGift: "pending" as const, page: 1 };
    const { rerender } = render(<GiftFilters {...props} filters={pending} />);
    expect(screen.getByText("12 return gifts are still to be given")).toBeInTheDocument();
    rerender(<GiftFilters {...props} matching={1} filters={pending} />);
    expect(screen.getByText("1 return gift is still to be given")).toBeInTheDocument();
    rerender(<GiftFilters {...props} filters={{ q: "", returnGift: "done", page: 1 }} />);
    expect(screen.queryByText(/still to be given/)).not.toBeInTheDocument();
  });
});

describe("GiftDrawer: the giver", () => {
  it("searches the guest list, and a picked guest is linked with the name copied", async () => {
    const user = userEvent.setup();
    answer(
      [{ id: GUEST, name: "Meena Reddy", household: "Reddy family" }],
      reply(201, { gift: gift() }),
    );
    const onSaved = vi.fn();
    render(<GiftDrawer events={events} onSaved={onSaved} onClose={() => {}} />);
    await user.type(screen.getByRole("combobox", { name: "Giver" }), "mee");
    const option = await screen.findByRole("option", { name: /Meena Reddy/ });
    expect(String(fetchMock.mock.calls[0]![0])).toBe("/api/guests?q=mee&limit=8");
    await user.click(option);
    expect(screen.getByRole("combobox", { name: "Giver" })).toHaveValue("Meena Reddy");
    expect(screen.getByText("From the guest list")).toBeInTheDocument();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Amount ₹"), "25,100");
    await user.click(screen.getByRole("button", { name: "Save gift" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(sentTo("/api/gifts", "POST")[0]).toMatchObject({
      giverName: "Meena Reddy",
      guestId: GUEST,
      cashPaise: 2510000,
    });
  });

  it("points aria-controls at the list only while it is open", async () => {
    const user = userEvent.setup();
    answer([{ id: GUEST, name: "Anil Kumar" }]);
    render(<GiftDrawer events={events} onSaved={() => {}} onClose={() => {}} />);
    const box = screen.getByRole("combobox", { name: "Giver" });
    expect(box).not.toHaveAttribute("aria-controls");
    await user.type(box, "ani");
    await screen.findByRole("listbox");
    expect(box).toHaveAttribute("aria-controls", "giver-listbox");
    await user.keyboard("{Escape}");
    expect(box).not.toHaveAttribute("aria-controls");
  });

  it("keeps a name typed by hand, with no guest link", async () => {
    const user = userEvent.setup();
    answer([], reply(201, { gift: gift() }));
    render(<GiftDrawer events={events} onSaved={() => {}} onClose={() => {}} />);
    await user.type(screen.getByRole("combobox", { name: "Giver" }), "Venkat Rao");
    expect(await screen.findByText(/No guest found/)).toBeInTheDocument();
    await user.type(screen.getByLabelText("Amount ₹"), "11116");
    await user.click(screen.getByRole("button", { name: "Save gift" }));
    await waitFor(() => expect(sentTo("/api/gifts", "POST")).toHaveLength(1));
    const body = sentTo("/api/gifts", "POST")[0];
    expect(body.giverName).toBe("Venkat Rao");
    expect(body).not.toHaveProperty("guestId");
  });

  it("works from the keyboard: arrows pick, Escape closes only the list", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    answer([
      { id: GUEST, name: "Anil Kumar" },
      { id: "h".repeat(24), name: "Anitha Rao" },
    ]);
    render(<GiftDrawer events={events} onSaved={() => {}} onClose={onClose} />);
    const box = screen.getByRole("combobox", { name: "Giver" });
    await user.type(box, "ani");
    await screen.findByRole("listbox");
    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(box).toHaveAttribute("aria-activedescendant", "giver-opt-1");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.type(box, "{Backspace}");
    await screen.findByRole("listbox");
    await user.keyboard("{ArrowDown}{Enter}");
    expect(box).toHaveValue("Anil Kumar");
  });

  it("drops the guest link when the name is edited afterwards", async () => {
    const user = userEvent.setup();
    answer([], reply(200, { gift: gift() }));
    render(
      <GiftDrawer
        gift={gift({ guestId: GUEST })}
        events={events}
        onSaved={() => {}}
        onClose={() => {}}
      />,
    );
    expect(screen.getByText("From the guest list")).toBeInTheDocument();
    await user.type(screen.getByRole("combobox", { name: "Giver" }), "s");
    expect(screen.queryByText("From the guest list")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(sentTo("/api/gifts/", "PATCH")).toHaveLength(1));
    expect(sentTo("/api/gifts/", "PATCH")[0]).toMatchObject({
      giverName: "Meena Reddys",
      guestId: null,
    });
  });
});

describe("GiftDrawer: cash or item", () => {
  it("shows the amount for Cash and the description for Item", async () => {
    const user = userEvent.setup();
    render(<GiftDrawer events={events} onSaved={() => {}} onClose={() => {}} />);
    expect(screen.getByLabelText("Amount ₹")).toBeInTheDocument();
    expect(screen.queryByLabelText("What was the gift?")).not.toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "Item" }));
    expect(screen.getByLabelText("What was the gift?")).toBeInTheDocument();
    expect(screen.queryByLabelText("Amount ₹")).not.toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "Cash" }));
    expect(screen.getByLabelText("Amount ₹")).toBeInTheDocument();
  });

  it("sends an item with no cash", async () => {
    const user = userEvent.setup();
    answer([], reply(201, { gift: gift() }));
    render(<GiftDrawer events={events} onSaved={() => {}} onClose={() => {}} />);
    await user.type(screen.getByRole("combobox", { name: "Giver" }), "Suresh");
    await user.click(screen.getByRole("radio", { name: "Item" }));
    await user.type(screen.getByLabelText("What was the gift?"), "Silver lamp");
    await user.selectOptions(screen.getByLabelText(/Event/), EVENT);
    await user.click(screen.getByRole("button", { name: "Save gift" }));
    await waitFor(() => expect(sentTo("/api/gifts", "POST")).toHaveLength(1));
    const body = sentTo("/api/gifts", "POST")[0];
    expect(body).toMatchObject({
      giverName: "Suresh",
      itemDescription: "Silver lamp",
      eventId: EVENT,
    });
    expect(body).not.toHaveProperty("cashPaise");
  });
});

describe("GiftDrawer: messages", () => {
  it("asks who gave it and for an amount, in the muted colour, and sends nothing", async () => {
    const user = userEvent.setup();
    render(<GiftDrawer events={events} onSaved={() => {}} onClose={() => {}} />);
    await user.click(screen.getByRole("button", { name: "Save gift" }));
    const giver = screen.getByText("Who gave this gift?");
    expect(giver).toHaveClass("text-error");
    expect(giver.className).not.toMatch(/red-/);
    expect(screen.getByText("Enter an amount or describe the gift.")).toBeInTheDocument();
    const box = screen.getByRole("combobox", { name: "Giver" });
    expect(box).toHaveFocus();
    expect(box).toHaveAttribute("aria-invalid", "true");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("asks for a description on an Item gift", async () => {
    const user = userEvent.setup();
    render(<GiftDrawer events={events} onSaved={() => {}} onClose={() => {}} />);
    await user.click(screen.getByRole("radio", { name: "Item" }));
    await user.click(screen.getByRole("button", { name: "Save gift" }));
    expect(screen.getByText("Enter an amount or describe the gift.")).toBeInTheDocument();
  });

  it("refuses zero and three decimals, and clears a message when the field is changed", async () => {
    const user = userEvent.setup();
    answer([]);
    render(<GiftDrawer events={events} onSaved={() => {}} onClose={() => {}} />);
    await user.type(screen.getByRole("combobox", { name: "Giver" }), "Anil");
    const amount = screen.getByLabelText("Amount ₹");
    await user.type(amount, "0");
    await user.click(screen.getByRole("button", { name: "Save gift" }));
    expect(screen.getByText("Enter an amount greater than zero.")).toBeInTheDocument();
    await user.clear(amount);
    await user.type(amount, "10.123");
    expect(screen.queryByText("Enter an amount greater than zero.")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save gift" }));
    expect(screen.getByText("Use at most 2 decimals.")).toBeInTheDocument();
    expect(sentTo("/api/gifts", "POST")).toHaveLength(0);
  });

  it("shows the server's field message under the field", async () => {
    const user = userEvent.setup();
    const message = "Enter a cash amount, describe the item, or both.";
    answer(
      [],
      reply(400, { error: { code: "GIFT_EMPTY", message, fields: { cashPaise: message } } }),
    );
    render(<GiftDrawer events={events} onSaved={() => {}} onClose={() => {}} />);
    await user.type(screen.getByRole("combobox", { name: "Giver" }), "Anil");
    await user.type(screen.getByLabelText("Amount ₹"), "50");
    await user.click(screen.getByRole("button", { name: "Save gift" }));
    expect(await screen.findByText(message)).toBeInTheDocument();
  });
});

describe("GiftDrawer: the return gift", () => {
  it("shows its fields only while the switch is on, and needs the text", async () => {
    const user = userEvent.setup();
    answer([]);
    render(<GiftDrawer events={events} onSaved={() => {}} onClose={() => {}} />);
    const toggle = screen.getByRole("switch", { name: "Return gift" });
    expect(toggle).toHaveAttribute("aria-checked", "false");
    expect(screen.queryByLabelText("What was given back")).not.toBeInTheDocument();
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(screen.getByLabelText("What was given back")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Already handed over" })).not.toBeChecked();
    await user.type(screen.getByRole("combobox", { name: "Giver" }), "Anil");
    await user.type(screen.getByLabelText("Amount ₹"), "500");
    await user.click(screen.getByRole("button", { name: "Save gift" }));
    expect(screen.getByText("Say what was given back.")).toBeInTheDocument();
    expect(sentTo("/api/gifts", "POST")).toHaveLength(0);
  });

  it("saves a handed-over return gift", async () => {
    const user = userEvent.setup();
    answer([], reply(201, { gift: gift() }));
    render(<GiftDrawer events={events} onSaved={() => {}} onClose={() => {}} />);
    await user.type(screen.getByRole("combobox", { name: "Giver" }), "Anil");
    await user.type(screen.getByLabelText("Amount ₹"), "500");
    await user.click(screen.getByRole("switch", { name: "Return gift" }));
    await user.type(screen.getByLabelText("What was given back"), "Silver coin");
    await user.click(screen.getByRole("checkbox", { name: "Already handed over" }));
    await user.click(screen.getByRole("button", { name: "Save gift" }));
    await waitFor(() => expect(sentTo("/api/gifts", "POST")).toHaveLength(1));
    expect(sentTo("/api/gifts", "POST")[0]).toMatchObject({
      returnGift: "Silver coin",
      returnGiftDone: true,
    });
  });

  it("offers Mark return gift as given only for a pending one, and saves the whole form", async () => {
    const user = userEvent.setup();
    answer([], reply(200, { gift: gift() }));
    const done = render(
      <GiftDrawer
        gift={gift({ returnGift: "Box", returnGiftDone: true })}
        events={events}
        onSaved={() => {}}
        onClose={() => {}}
      />,
    );
    expect(
      screen.queryByRole("button", { name: "Mark return gift as given" }),
    ).not.toBeInTheDocument();
    done.unmount();

    const onSaved = vi.fn();
    render(
      <GiftDrawer
        gift={gift({ returnGift: "Box", returnGiftDone: false })}
        events={events}
        onSaved={onSaved}
        onClose={() => {}}
      />,
    );
    await user.type(screen.getByLabelText(/Note/), " today");
    await user.click(screen.getByRole("button", { name: "Mark return gift as given" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(sentTo("/api/gifts/", "PATCH")[0]).toMatchObject({
      returnGift: "Box",
      returnGiftDone: true,
      note: "Blessings from Hyderabad today",
    });
  });

  it("shows the box ticked when Mark return gift as given fails to save", async () => {
    const user = userEvent.setup();
    answer([], reply(500, { error: { code: "SERVER_ERROR", message: "Oops." } }));
    render(
      <GiftDrawer
        gift={gift({ returnGift: "Box", returnGiftDone: false })}
        events={events}
        onSaved={() => {}}
        onClose={() => {}}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Mark return gift as given" }));
    expect(await screen.findByText("Oops.")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Already handed over" })).toBeChecked();
    expect(
      screen.queryByRole("button", { name: "Mark return gift as given" }),
    ).not.toBeInTheDocument();
  });

  it("is not offered when adding", () => {
    render(<GiftDrawer events={events} onSaved={() => {}} onClose={() => {}} />);
    expect(
      screen.queryByRole("button", { name: "Mark return gift as given" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete gift" })).not.toBeInTheDocument();
  });

  it("turning the switch off clears the return gift when editing", async () => {
    const user = userEvent.setup();
    answer([], reply(200, { gift: gift() }));
    render(
      <GiftDrawer
        gift={gift({ returnGift: "Box" })}
        events={events}
        onSaved={() => {}}
        onClose={() => {}}
      />,
    );
    await user.click(screen.getByRole("switch", { name: "Return gift" }));
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(sentTo("/api/gifts/", "PATCH")).toHaveLength(1));
    expect(sentTo("/api/gifts/", "PATCH")[0]).toMatchObject({
      returnGift: null,
      returnGiftDone: false,
    });
  });
});

describe("GiftsEmpty", () => {
  it("has the copy and an Add gift button", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    render(<GiftsEmpty onAdd={onAdd} />);
    expect(screen.getByRole("heading", { name: "No gifts yet" })).toBeInTheDocument();
    expect(
      screen.getByText(
        "Note down gifts and cash as they arrive, and keep track of the return gift you give back.",
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add gift" }));
    expect(onAdd).toHaveBeenCalled();
  });
});

describe("GiftsView", () => {
  const initial = (items: GiftItem[], extra: Partial<GiftList> = {}) => ({
    list: list(items, extra),
    filters: NO_GIFT_FILTERS,
    cursors: [undefined] as (string | undefined)[],
  });
  const view = (items: GiftItem[], s: GiftSummary = summary) =>
    render(<GiftsView initial={initial(items)} summary={s} events={events} />);

  it("shows the title, the cards, the rows and the cash on these rows", () => {
    view([gift(), gift({ id: "b".repeat(24), giverName: "Anil" })]);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Gifts and blessings");
    expect(screen.getByText("Who gave what, and what you gave back.")).toBeInTheDocument();
    expect(screen.getByText("Cash received").nextSibling).toHaveTextContent("₹7,35,500");
    expect(screen.getByText("Showing 1–2 of 2")).toBeInTheDocument();
    expect(screen.getByText(/Cash received on these rows:/)).toHaveTextContent("₹50,200");
    expect(screen.getByRole("link", { name: "Gifts" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Expenses" })).toHaveAttribute("href", "/money");
  });

  it("shows the empty state when there are no gifts at all", async () => {
    const user = userEvent.setup();
    view([], emptySummary);
    expect(screen.getByRole("heading", { name: "No gifts yet" })).toBeInTheDocument();
    expect(screen.queryByRole("search")).not.toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "Add gift" })[0]!);
    expect(screen.getByRole("dialog", { name: /Add gift/ })).toBeInTheDocument();
  });

  it("filters through the API and the address bar, with one Clear filters", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(reply(200, list([gift({ returnGift: "Box" })], { count: 46 })));
    view([gift()]);
    await user.selectOptions(screen.getByLabelText("Return gift"), "pending");
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(String(fetchMock.mock.calls[0]![0])).toContain("returnGiftDone=false");
    expect(window.location.search).toBe("?return=pending");
    expect(await screen.findByText("Return gift: Pending")).toBeInTheDocument();
    expect(await screen.findByText("46 return gifts are still to be given")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Clear filters" })).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    await waitFor(() => expect(screen.queryByText("Return gift: Pending")).not.toBeInTheDocument());
    expect(window.location.search).toBe("");
  });

  it("keeps a search typed just before another filter changes", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(reply(200, list([gift()])));
    view([gift()]);
    await user.type(screen.getByRole("searchbox"), "abc");
    await user.selectOptions(screen.getByLabelText("Type"), "cash");
    await waitFor(() => expect(window.location.search).toContain("q=abc"));
    await waitFor(() => {
      const last = String(fetchMock.mock.calls.at(-1)![0]);
      expect(last).toContain("q=abc");
      expect(last).toContain("type=cash");
    });
  });

  it("says when filters match nothing, with a single Clear filters", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(reply(200, list([])));
    view([gift()]);
    await user.selectOptions(screen.getByLabelText("Type"), "item");
    expect(
      await screen.findByRole("heading", { name: "No gifts match these filters" }),
    ).toBeVisible();
    expect(screen.queryByRole("heading", { name: "No gifts yet" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Clear filters" })).toHaveLength(1);
  });

  it("offers a retry when a page cannot be loaded", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      reply(500, { error: { code: "SERVER_ERROR", message: "Oops." } }),
    );
    view([gift()]);
    await user.selectOptions(screen.getByLabelText("Type"), "cash");
    expect(await screen.findByText("We couldn't load your gifts")).toBeInTheDocument();
    fetchMock.mockResolvedValue(reply(200, list([gift()])));
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() =>
      expect(screen.queryByText("We couldn't load your gifts")).not.toBeInTheDocument(),
    );
  });

  it("asks before deleting, and deletes only on Delete gift", async () => {
    const user = userEvent.setup();
    view([gift()]);
    await user.click(screen.getAllByRole("button", { name: /Edit gift from/ })[0]!);
    await user.click(screen.getByRole("button", { name: "Delete gift" }));
    const dialog = screen.getByRole("dialog", { name: "Delete this gift?" });
    expect(
      within(dialog).getByText(
        "The gift from Meena Reddy will be removed from the log. This can't be undone.",
      ),
    ).toBeInTheDocument();
    // Keep: nothing is sent.
    await user.click(within(dialog).getByRole("button", { name: "Keep gift" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    // Escape also keeps it.
    await user.click(screen.getAllByRole("button", { name: /Edit gift from/ })[0]!);
    await user.click(screen.getByRole("button", { name: "Delete gift" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockImplementation(async (url: string, init?: { method?: string }) =>
      init?.method === "DELETE" ? reply(200, {}) : afterChange(url),
    );
    await user.click(screen.getAllByRole("button", { name: /Edit gift from/ })[0]!);
    await user.click(screen.getByRole("button", { name: "Delete gift" }));
    const confirm = screen.getByRole("dialog", { name: "Delete this gift?" });
    expect(within(confirm).getByRole("button", { name: "Delete gift" })).toHaveClass("bg-error");
    await user.click(within(confirm).getByRole("button", { name: "Delete gift" }));
    await waitFor(() => expect(sentTo("/api/gifts/", "DELETE")).toHaveLength(1));
    expect(await screen.findByText("Gift deleted.")).toBeInTheDocument();
  });

  it("treats a gift that is already gone as deleted", async () => {
    const user = userEvent.setup();
    view([gift()]);
    fetchMock.mockImplementation(async (url: string, init?: { method?: string }) =>
      init?.method === "DELETE"
        ? reply(404, { error: { code: "NOT_FOUND", message: "Not found." } })
        : afterChange(url),
    );
    await user.click(screen.getAllByRole("button", { name: /Edit gift from/ })[0]!);
    await user.click(screen.getByRole("button", { name: "Delete gift" }));
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Delete gift" }),
    );
    expect(await screen.findByText("Gift deleted.")).toBeInTheDocument();
  });

  it("shows a gift whose guest was removed with the name and no guest chip", () => {
    view([gift({ giverName: "Old Guest" })]);
    expect(screen.getAllByText("Old Guest").length).toBeGreaterThan(0);
    expect(screen.queryByText("From guest list")).not.toBeInTheDocument();
  });
});

describe("the gifts export", () => {
  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => "blob:test");
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  });

  it("downloads with the filters", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(reply(200, null));
    render(
      <ExportButton
        path="/api/gifts/export?type=cash"
        fallbackName="make-my-marriage-gifts.xlsx"
      />,
    );
    await user.click(screen.getByRole("button", { name: "Export to Excel" }));
    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith("/api/gifts/export?type=cash");
  });

  it("shows a quiet message when the export fails", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(
      reply(400, { error: { code: "VALIDATION_FAILED", message: "Narrow the filters first." } }),
    );
    render(<ExportButton path="/api/gifts/export" fallbackName="make-my-marriage-gifts.xlsx" />);
    await user.click(screen.getByRole("button", { name: "Export to Excel" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Narrow the filters first.");
    expect(alert).toHaveClass("text-error");
  });
});
