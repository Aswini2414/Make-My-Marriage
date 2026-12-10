// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DeleteExpenseModal } from "@/components/money/DeleteExpenseModal";
import { ExpenseDrawer } from "@/components/money/ExpenseDrawer";
import { ExpenseFilters } from "@/components/money/ExpenseFilters";
import { ExpenseCards, ExpenseTable } from "@/components/money/ExpenseRows";
import { ExpensesEmpty } from "@/components/money/ExpenseStates";
import { ExpensesView } from "@/components/money/ExpensesView";
import { ExportButton } from "@/components/money/ExportButton";
import { SummaryCards } from "@/components/money/SummaryCards";
import { WhereMoneyWent } from "@/components/money/WhereMoneyWent";
import { NO_FILTERS } from "@/modules/money/format";
import type { ExpenseItem, ExpenseList, ExpenseSummary } from "@/modules/money/types";

// Component tests for the Money page. The API is a fake `fetch`: no network, no database.

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));

const EVENT = "e".repeat(24);
const events = [
  { id: EVENT, name: "Haldi" },
  { id: "f".repeat(24), name: "Reception" },
];

const summary: ExpenseSummary = {
  totalPaise: 125000000,
  count: 64,
  lastDate: "2026-12-02",
  byCategory: [
    { category: "catering", totalPaise: 62000000 },
    { category: "decoration", totalPaise: 38000000 },
    { category: "venue", totalPaise: 32000000 },
    { category: "jewellery", totalPaise: 24500000 },
    { category: "clothing", totalPaise: 16030000 },
    { category: "photography_video", totalPaise: 12000000 },
    { category: "travel", totalPaise: 5000000 },
    { category: "other", totalPaise: 100000 },
  ],
  byEvent: [
    { eventId: EVENT, name: "Haldi", totalPaise: 75000000 },
    { eventId: null, name: "No event", totalPaise: 12000000 },
  ],
  byPaidBy: [{ paidBy: "Radha's father", totalPaise: 84000000 }],
};

const emptySummary: ExpenseSummary = {
  totalPaise: 0,
  count: 0,
  lastDate: null,
  byCategory: [],
  byEvent: [],
  byPaidBy: [],
};

const expense = (extra: Partial<ExpenseItem> = {}): ExpenseItem => ({
  id: "a".repeat(24),
  amountPaise: 12000000,
  date: "2026-12-02",
  category: "decoration",
  paidBy: "Radha's father",
  mode: "bank_transfer",
  note: "Mandap decoration",
  hasReceipt: false,
  createdBy: { id: "b".repeat(24), name: "Leela" },
  ...extra,
});

/** A fake fetch response: only what lib/api-client and lib/download read. */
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

describe("SummaryCards", () => {
  it("shows the four numbers in rupees with Indian grouping", () => {
    render(<SummaryCards summary={summary} />);
    expect(screen.getByText("Total spent").nextSibling).toHaveTextContent("₹12,50,000");
    expect(screen.getByText("Expenses logged").nextSibling).toHaveTextContent("64");
    expect(screen.getByText("Biggest category").nextSibling).toHaveTextContent(
      "Catering ₹6,20,000",
    );
    expect(screen.getByText("Last expense").nextSibling).toHaveTextContent("2 Dec 2026");
  });

  it("is calm with nothing recorded", () => {
    render(<SummaryCards summary={emptySummary} />);
    expect(screen.getByText("Total spent").nextSibling).toHaveTextContent("₹0");
    expect(screen.getByText("Biggest category").nextSibling).toHaveTextContent("None yet");
    expect(screen.getByText("Last expense").nextSibling).toHaveTextContent("None yet");
  });
});

describe("WhereMoneyWent", () => {
  it("lists the top six of each list, amounts beside names, bars relative to the largest", () => {
    render(<WhereMoneyWent summary={summary} filtered={false} />);
    const categories = screen.getByRole("region", { name: "By category" });
    const lines = within(categories).getAllByRole("listitem");
    expect(lines).toHaveLength(6); // the seventh and eighth are left out
    expect(within(categories).queryByText("Travel")).not.toBeInTheDocument();
    expect(within(lines[0]!).getByText("₹6,20,000")).toBeInTheDocument();
    const widths = lines.map((li) => (li.querySelector("[style]") as HTMLElement).style.width);
    expect(widths[0]).toBe("100%");
    expect(widths[1]).toBe("61%"); // 38,00,000 / 62,00,000
    const events = screen.getByRole("region", { name: "By event" });
    expect(within(events).getByText("No event")).toBeInTheDocument();
    expect(within(events).getByText("₹7,50,000")).toBeInTheDocument();
  });

  it("says it covers everything while filters are on", () => {
    const { rerender } = render(<WhereMoneyWent summary={summary} filtered={false} />);
    expect(screen.queryByText(/not only the filtered rows/)).not.toBeInTheDocument();
    rerender(<WhereMoneyWent summary={summary} filtered />);
    expect(screen.getByText(/not only the filtered rows/)).toBeInTheDocument();
  });
});

describe("ExpenseFilters", () => {
  const props = {
    query: "",
    events,
    payers: ["Radha", "Krishna"],
    today: "2026-12-07",
    onQuery: vi.fn(),
    onChange: vi.fn(),
    onRemove: vi.fn(),
    onClear: vi.fn(),
  };

  it("shows no chips and no clear link when nothing is filtered", () => {
    render(<ExpenseFilters {...props} filters={NO_FILTERS} />);
    expect(screen.queryByRole("group", { name: "Active filters" })).not.toBeInTheDocument();
    expect(screen.queryByText("Clear filters")).not.toBeInTheDocument();
  });

  it("shows a chip for each filter, removes one, and clears all", async () => {
    const user = userEvent.setup();
    render(
      <ExpenseFilters
        {...props}
        filters={{ ...NO_FILTERS, category: "catering", eventId: EVENT, from: "2026-10-01" }}
      />,
    );
    const chips = within(screen.getByRole("group", { name: "Active filters" }));
    expect(chips.getByText("Category: Catering")).toBeInTheDocument();
    expect(chips.getByText("Event: Haldi")).toBeInTheDocument();
    expect(chips.getByText("From: 1 Oct 2026")).toBeInTheDocument();
    await user.click(chips.getByRole("button", { name: "Remove filter Category: Catering" }));
    expect(props.onRemove).toHaveBeenCalledWith("category");
    await user.click(chips.getByRole("button", { name: "Clear filters" }));
    expect(props.onClear).toHaveBeenCalled();
  });

  it("sends the chosen category and typed search text", async () => {
    const user = userEvent.setup();
    render(<ExpenseFilters {...props} filters={NO_FILTERS} />);
    await user.selectOptions(screen.getByLabelText("Category"), "venue");
    expect(props.onChange).toHaveBeenCalledWith({ category: "venue" });
    await user.type(screen.getByRole("searchbox", { name: "Search notes" }), "a");
    expect(props.onQuery).toHaveBeenCalledWith("a");
  });
});

describe("ExpenseTable and ExpenseCards", () => {
  const noop = () => {};

  it("labels every column header and hides Vendor when no row has one", () => {
    render(<ExpenseTable items={[expense()]} onEdit={noop} onDelete={noop} onViewReceipt={noop} />);
    const headers = screen.getAllByRole("columnheader", { hidden: true });
    expect(headers.every((h) => h.getAttribute("scope") === "col")).toBe(true);
    expect(screen.queryByRole("columnheader", { name: "Vendor", hidden: true })).toBeNull();
    expect(screen.getByRole("columnheader", { name: "Amount", hidden: true })).toBeInTheDocument();
  });

  it("shows the Vendor column once a loaded row has a vendor", () => {
    render(
      <ExpenseTable
        items={[expense(), expense({ vendorId: "v" })]}
        onEdit={noop}
        onDelete={noop}
        onViewReceipt={noop}
      />,
    );
    expect(screen.getByRole("columnheader", { name: "Vendor", hidden: true })).toBeInTheDocument();
  });

  it("says General when there is no event, and shows the event name when there is one", () => {
    render(
      <ExpenseCards
        items={[expense(), expense({ id: "c".repeat(24), eventName: "Haldi" })]}
        onEdit={noop}
        onDelete={noop}
        onViewReceipt={noop}
      />,
    );
    expect(screen.getByText(/General/)).toBeInTheDocument();
    expect(screen.getByText(/Haldi/)).toBeInTheDocument();
  });

  it("names a row's menu by what it is, and opens Edit", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    render(
      <ExpenseCards items={[expense()]} onEdit={onEdit} onDelete={noop} onViewReceipt={noop} />,
    );
    await user.click(screen.getByRole("button", { name: "More actions for Decoration ₹1,20,000" }));
    await user.click(screen.getByRole("menuitem", { name: "Edit" }));
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: "a".repeat(24) }));
  });
});

describe("ExpensesEmpty", () => {
  it("explains the log and opens the Add panel", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    render(<ExpensesEmpty onAdd={onAdd} />);
    expect(screen.getByRole("heading", { name: "No expenses yet" })).toBeInTheDocument();
    expect(
      screen.getByText(
        "Record what you spend as you go. There are no budgets here, just a clear log.",
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add expense" }));
    expect(onAdd).toHaveBeenCalled();
  });
});

describe("ExpenseDrawer", () => {
  const base = {
    events,
    payers: ["Radha"],
    today: "2026-12-07",
    onSaved: vi.fn(),
    onClose: vi.fn(),
  };

  async function fill(user: ReturnType<typeof userEvent.setup>, amount: string) {
    await user.type(screen.getByLabelText("Amount"), amount);
    await user.selectOptions(screen.getByLabelText("Category"), "decoration");
    await user.type(screen.getByLabelText("Paid by"), "Radha");
    await user.click(screen.getByRole("radio", { name: "UPI" }));
  }

  it("refuses a zero amount, with the message under the field and nothing sent", async () => {
    const user = userEvent.setup();
    render(<ExpenseDrawer {...base} />);
    await fill(user, "0");
    await user.click(screen.getByRole("button", { name: "Save expense" }));
    expect(screen.getByText("Enter an amount greater than zero.")).toBeInTheDocument();
    expect(screen.getByLabelText("Amount")).toHaveAttribute("aria-invalid", "true");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses more than two decimals", async () => {
    const user = userEvent.setup();
    render(<ExpenseDrawer {...base} />);
    await fill(user, "12.345");
    await user.click(screen.getByRole("button", { name: "Save expense" }));
    expect(screen.getByText("Use at most 2 decimals.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses a missing category, payer and mode, and moves focus to the first problem", async () => {
    const user = userEvent.setup();
    render(<ExpenseDrawer {...base} />);
    await user.type(screen.getByLabelText("Amount"), "500");
    await user.click(screen.getByRole("button", { name: "Save expense" }));
    expect(screen.getByText("Choose a category.")).toBeInTheDocument();
    expect(screen.getByText("Enter who paid.")).toBeInTheDocument();
    expect(screen.getByText("Choose how it was paid.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("Category")).toHaveFocus());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends paise and never a vendor, then reports the saved expense", async () => {
    const user = userEvent.setup();
    const saved = expense({ amountPaise: 12000000 });
    fetchMock.mockResolvedValue(reply(201, { expense: saved }));
    const onSaved = vi.fn();
    render(<ExpenseDrawer {...base} onSaved={onSaved} />);
    await fill(user, "1,20,000");
    await user.click(screen.getByRole("button", { name: "Save expense" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved));
    const [body] = sentTo("/api/expenses", "POST");
    expect(body).toEqual({
      amountPaise: 12000000,
      date: "2026-12-07",
      category: "decoration",
      paidBy: "Radha",
      mode: "upi",
    });
    expect(body).not.toHaveProperty("vendorId");
  });

  it("edits with PATCH and clears an emptied event with null", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(reply(200, { expense: expense() }));
    render(<ExpenseDrawer {...base} expense={expense({ eventId: EVENT, eventName: "Haldi" })} />);
    expect(screen.getByLabelText("Amount")).toHaveValue("1,20,000");
    await user.selectOptions(screen.getByLabelText(/Event/), "");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [body] = sentTo(`/api/expenses/${"a".repeat(24)}`, "PATCH");
    expect(body.eventId).toBeNull();
    expect(body).not.toHaveProperty("vendorId");
  });

  it("shows the server's message under the field it names", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(
      reply(400, {
        error: {
          code: "VALIDATION_FAILED",
          message: "Check the form.",
          fields: { amountPaise: "Too much." },
        },
      }),
    );
    render(<ExpenseDrawer {...base} />);
    await fill(user, "5");
    await user.click(screen.getByRole("button", { name: "Save expense" }));
    expect(await screen.findByText("Too much.")).toBeInTheDocument();
    expect(screen.getByLabelText("Amount")).toHaveAttribute("aria-invalid", "true");
  });

  it("shows the vendor area disabled, and a photo picker for the receipt", () => {
    render(<ExpenseDrawer {...base} />);
    expect(screen.getByLabelText(/Vendor/)).toBeDisabled();
    expect(screen.getByText("Add vendors on the Vendors page")).toBeInTheDocument();
    expect(screen.getByText("Add a photo of the receipt")).toBeInTheDocument();
    expect(document.querySelector('input[type="file"]')).toHaveAttribute("accept", "image/*");
  });

  it("offers Delete only when editing", async () => {
    const onDelete = vi.fn();
    const { unmount } = render(<ExpenseDrawer {...base} />);
    expect(screen.queryByRole("button", { name: "Delete expense" })).not.toBeInTheDocument();
    unmount();
    const user = userEvent.setup();
    render(<ExpenseDrawer {...base} expense={expense()} onDelete={onDelete} />);
    await user.click(screen.getByRole("button", { name: "Delete expense" }));
    expect(onDelete).toHaveBeenCalled();
  });
});

describe("DeleteExpenseModal", () => {
  it("names what will be removed, and keeping it sends nothing", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<DeleteExpenseModal expense={expense()} onClose={onClose} onDeleted={vi.fn()} />);
    expect(screen.getByRole("dialog", { name: "Delete this expense?" })).toBeInTheDocument();
    expect(
      screen.getByText(
        "Mandap decoration, ₹1,20,000 on 2 Dec 2026 will be removed from the log. This can't be undone.",
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Keep expense" }));
    expect(onClose).toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("deletes through the API and reports it", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(reply(204, null));
    const onDeleted = vi.fn();
    render(<DeleteExpenseModal expense={expense()} onClose={vi.fn()} onDeleted={onDeleted} />);
    await user.click(screen.getByRole("button", { name: "Delete expense" }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalledWith("a".repeat(24)));
    expect(fetchMock.mock.calls[0]![0]).toBe(`/api/expenses/${"a".repeat(24)}`);
    expect(fetchMock.mock.calls[0]![1].method).toBe("DELETE");
  });

  it("keeps the dialog open with the API's message when the delete fails", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(
      reply(500, { error: { code: "SERVER_ERROR", message: "Try later." } }),
    );
    const onDeleted = vi.fn();
    render(<DeleteExpenseModal expense={expense()} onClose={vi.fn()} onDeleted={onDeleted} />);
    await user.click(screen.getByRole("button", { name: "Delete expense" }));
    expect(await screen.findByText("Try later.")).toBeInTheDocument();
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it("closes with the Escape key", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<DeleteExpenseModal expense={expense()} onClose={onClose} onDeleted={vi.fn()} />);
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
  });
});

describe("ExportButton", () => {
  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => "blob:test");
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  });

  it("shows a loading state, then downloads with the file name the API gave", async () => {
    const user = userEvent.setup();
    let finish!: (value: unknown) => void;
    fetchMock.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    render(
      <ExportButton
        path="/api/expenses/export?mode=cash"
        fallbackName="make-my-marriage-expenses.xlsx"
      />,
    );
    await user.click(screen.getByRole("button", { name: "Export to Excel" }));
    const busy = screen.getByRole("button", { name: "Preparing…" });
    expect(busy).toBeDisabled();
    finish(
      reply(200, null, {
        "content-disposition": 'attachment; filename="make-my-marriage-expenses-2026-12-07.xlsx"',
      }),
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Export to Excel" })).toBeEnabled(),
    );
    expect(fetchMock).toHaveBeenCalledWith("/api/expenses/export?mode=cash");
    expect(URL.createObjectURL).toHaveBeenCalled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows the API's message quietly when the export fails", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(
      reply(400, { error: { code: "VALIDATION_FAILED", message: "Narrow the filters first." } }),
    );
    render(
      <ExportButton path="/api/expenses/export" fallbackName="make-my-marriage-expenses.xlsx" />,
    );
    await user.click(screen.getByRole("button", { name: "Export to Excel" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Narrow the filters first.");
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Export to Excel" })).toBeEnabled();
  });

  it("says so plainly when the server cannot be reached", async () => {
    const user = userEvent.setup();
    fetchMock.mockRejectedValue(new Error("offline"));
    render(
      <ExportButton path="/api/expenses/export" fallbackName="make-my-marriage-expenses.xlsx" />,
    );
    await user.click(screen.getByRole("button", { name: "Export to Excel" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't reach the server");
  });
});

describe("ExpensesView", () => {
  const list = (items: ExpenseItem[], extra: Partial<ExpenseList> = {}): ExpenseList => ({
    items,
    totalPaise: items.reduce((n, e) => n + e.amountPaise, 0),
    count: items.length,
    ...extra,
  });
  const view = (initialList: ExpenseList, s: ExpenseSummary = summary) =>
    render(
      <ExpensesView
        initial={{ list: initialList, filters: NO_FILTERS, cursors: [undefined] }}
        summary={s}
        events={events}
        vendors={[]}
        payers={["Radha"]}
        today="2026-12-07"
      />,
    );

  it("shows the empty state when there are no expenses at all", () => {
    view(list([]), emptySummary);
    expect(screen.getByRole("heading", { name: "No expenses yet" })).toBeInTheDocument();
    expect(screen.queryByRole("search", { name: "Filter expenses" })).not.toBeInTheDocument();
  });

  it("shows the total of the rows and where it is up to", () => {
    view(list([expense(), expense({ id: "c".repeat(24), amountPaise: 3000000 })], { count: 64 }));
    expect(screen.getByText("Showing 1–2 of 64")).toBeInTheDocument();
    expect(screen.getByText("Total of all expenses: ₹1,50,000")).toBeInTheDocument();
  });

  it("filters through the API, shows a chip, and clears it", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(reply(200, list([expense({ category: "venue" })])));
    view(list([expense()]));
    await user.selectOptions(screen.getByLabelText("Category"), "venue");
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(String(fetchMock.mock.calls[0]![0])).toContain("category=venue");
    expect(String(fetchMock.mock.calls[0]![0])).toContain("limit=25");
    expect(window.location.search).toBe("?category=venue");
    expect(await screen.findByText("Category: Venue")).toBeInTheDocument();
    // The total says it is for the filtered rows, and the panel says it still covers everything.
    expect(screen.getByText(/Total of the rows matching these filters/)).toBeInTheDocument();
    expect(screen.getByText(/not only the filtered rows/)).toBeInTheDocument();

    fetchMock.mockResolvedValue(reply(200, list([expense()])));
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    await waitFor(() => expect(screen.queryByText("Category: Venue")).not.toBeInTheDocument());
    expect(window.location.search).toBe("");
  });

  it("tells filters that match nothing apart from an empty log", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(reply(200, list([])));
    view(list([expense()]));
    await user.selectOptions(screen.getByLabelText("Mode"), "cash");
    expect(
      await screen.findByRole("heading", { name: "No expenses match these filters" }),
    ).toBeVisible();
    expect(screen.queryByRole("heading", { name: "No expenses yet" })).not.toBeInTheDocument();
    // One way to clear, not two.
    expect(screen.getAllByRole("button", { name: "Clear filters" })).toHaveLength(1);
  });

  it("offers a retry when a page cannot be loaded", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      reply(500, { error: { code: "SERVER_ERROR", message: "Oops." } }),
    );
    view(list([expense()]));
    await user.selectOptions(screen.getByLabelText("Mode"), "cash");
    expect(await screen.findByRole("alert")).toHaveTextContent("Oops.");
    fetchMock.mockResolvedValue(reply(200, list([expense()])));
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  });

  it("opens Add, saves, then reloads the list and the numbers from the API", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(async (url: string, init?: { method?: string }) => {
      if (init?.method === "POST") return reply(201, { expense: expense() });
      if (url.startsWith("/api/expenses/summary")) return reply(200, { ...summary, count: 65 });
      if (url.startsWith("/api/expenses/payers")) return reply(200, { items: ["Radha"] });
      return reply(200, list([expense()], { count: 65 }));
    });
    view(list([expense()]));
    await user.click(screen.getAllByRole("button", { name: "Add expense" })[0]!);
    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByLabelText("Amount"), "500");
    await user.selectOptions(within(dialog).getByLabelText("Category"), "travel");
    await user.type(within(dialog).getByLabelText("Paid by"), "Radha");
    await user.click(within(dialog).getByRole("radio", { name: "Cash" }));
    await user.click(within(dialog).getByRole("button", { name: "Save expense" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByText("65")).toBeInTheDocument()); // "Expenses logged"
    expect(screen.getByText("Expense added.")).toBeInTheDocument();
  });
});
