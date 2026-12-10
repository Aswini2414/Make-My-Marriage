// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ExpenseDrawer } from "@/components/money/ExpenseDrawer";
import { ExpenseFilters } from "@/components/money/ExpenseFilters";
import { ExpenseCards, ExpenseTable } from "@/components/money/ExpenseRows";
import { ExpensesView } from "@/components/money/ExpensesView";
import {
  dropUnknownVendor,
  expenseFiltersToQuery,
  filterChips,
  filterParams,
  hasAnyVendor,
  NO_FILTERS,
  parseExpenseFilters,
  resolveAutoAdd,
} from "@/modules/money/format";
import type { ExpenseItem, ExpenseList, ExpenseSummary } from "@/modules/money/types";

// Vendors in Money: the Vendor field, column and filter, and the "Add payment" link from a
// vendor's page. The API is a fake `fetch`.

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));

const V1 = "1".repeat(24);
const V2 = "2".repeat(24);
const FOREIGN = "9".repeat(24);
const vendors = [
  { id: V1, name: "Pixel & Frame" },
  { id: V2, name: "Annapurna Caterers" },
];

const expense = (extra: Partial<ExpenseItem> = {}): ExpenseItem => ({
  id: "a".repeat(24),
  amountPaise: 12_000_000,
  date: "2026-12-02",
  category: "decoration",
  paidBy: "Radha's father",
  mode: "bank_transfer",
  hasReceipt: false,
  createdBy: { id: "b".repeat(24), name: "Leela" },
  ...extra,
});

const reply = (status: number, body: unknown) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: new Headers({ "content-type": "application/json" }),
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

const sentTo = (path: string, method: string) =>
  fetchMock.mock.calls
    .filter(([url, init]) => String(url).startsWith(path) && (init?.method ?? "GET") === method)
    .map(([, init]) => (init?.body ? JSON.parse(init.body as string) : undefined));

describe("the Vendor field in the expense panel", () => {
  const base = {
    events: [],
    vendors,
    payers: [],
    today: "2026-12-07",
    onSaved: vi.fn(),
    onClose: vi.fn(),
  };

  async function fill(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByLabelText("Amount"), "5000");
    await user.selectOptions(screen.getByLabelText("Category"), "decoration");
    await user.type(screen.getByLabelText("Paid by"), "Radha");
    await user.click(screen.getByLabelText("UPI"));
  }

  it("is enabled, with No vendor first and this wedding's vendors after", () => {
    render(<ExpenseDrawer {...base} />);
    const select = screen.getByLabelText(/^Vendor/);
    expect(select).toBeEnabled();
    expect(
      within(select)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["No vendor", "Pixel & Frame", "Annapurna Caterers"]);
  });

  it("stays disabled with a hint while there are no vendors", () => {
    render(<ExpenseDrawer {...base} vendors={[]} />);
    expect(screen.getByLabelText(/^Vendor/)).toBeDisabled();
    expect(screen.getByText("Add vendors on the Vendors page")).toBeInTheDocument();
  });

  it("sends the chosen vendor", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(reply(201, { expense: expense() }));
    render(<ExpenseDrawer {...base} />);
    await fill(user);
    await user.selectOptions(screen.getByLabelText(/^Vendor/), V2);
    await user.click(screen.getByRole("button", { name: "Save expense" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(sentTo("/api/expenses", "POST")[0].vendorId).toBe(V2);
  });

  it("sends no vendor when none is chosen", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(reply(201, { expense: expense() }));
    render(<ExpenseDrawer {...base} />);
    await fill(user);
    await user.click(screen.getByRole("button", { name: "Save expense" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(sentTo("/api/expenses", "POST")[0]).not.toHaveProperty("vendorId");
  });

  it("starts with the vendor from an Add payment link", () => {
    render(<ExpenseDrawer {...base} defaultVendorId={V1} />);
    expect(screen.getByLabelText(/^Vendor/)).toHaveValue(V1);
  });

  it("clears the vendor with null when editing, and leaves an unchanged one alone", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(reply(200, { expense: expense() }));
    const { unmount } = render(
      <ExpenseDrawer {...base} expense={expense({ vendorId: V1, vendorName: "Pixel & Frame" })} />,
    );
    await user.selectOptions(screen.getByLabelText(/^Vendor/), "");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(sentTo(`/api/expenses/${"a".repeat(24)}`, "PATCH")[0].vendorId).toBeNull();
    unmount();

    fetchMock.mockClear();
    render(
      <ExpenseDrawer {...base} expense={expense({ vendorId: V1, vendorName: "Pixel & Frame" })} />,
    );
    await user.type(screen.getByLabelText(/Note/), "x");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(sentTo(`/api/expenses/${"a".repeat(24)}`, "PATCH")[0]).not.toHaveProperty("vendorId");
  });

  it("does not send a vendor when saving an expense whose vendor was deleted", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(reply(200, { expense: expense() }));
    render(<ExpenseDrawer {...base} expense={expense({ vendorName: "Gone Studio" })} />);
    await user.type(screen.getByLabelText(/Note/), "x");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(sentTo(`/api/expenses/${"a".repeat(24)}`, "PATCH")[0]).not.toHaveProperty("vendorId");
  });

  it("shows a deleted vendor's kept name, and No vendor clears it with null", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(reply(200, { expense: expense() }));
    render(<ExpenseDrawer {...base} expense={expense({ vendorName: "Gone Studio" })} />);
    const field = screen.getByLabelText(/^Vendor/);
    expect(field).toHaveValue("kept");
    expect(
      within(field).getByRole("option", { name: "Gone Studio (deleted)" }),
    ).toBeInTheDocument();
    await user.selectOptions(field, "");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(sentTo(`/api/expenses/${"a".repeat(24)}`, "PATCH")[0].vendorId).toBeNull();
  });

  it("can clear a kept name even when the wedding has no vendors left", () => {
    render(
      <ExpenseDrawer {...base} vendors={[]} expense={expense({ vendorName: "Gone Studio" })} />,
    );
    expect(screen.getByLabelText(/^Vendor/)).toBeEnabled();
  });

  it("shows the server's vendor message under the field", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(
      reply(400, {
        error: {
          code: "VALIDATION_FAILED",
          message: "Some fields need fixing.",
          fields: { vendorId: "Choose a vendor from your list." },
        },
      }),
    );
    render(<ExpenseDrawer {...base} />);
    await fill(user);
    await user.selectOptions(screen.getByLabelText(/^Vendor/), V1);
    await user.click(screen.getByRole("button", { name: "Save expense" }));
    expect(await screen.findByText("Choose a vendor from your list.")).toBeInTheDocument();
  });

  it("adds a search box for a long list, which narrows the choices", async () => {
    const user = userEvent.setup();
    const many = Array.from({ length: 12 }, (_, i) => ({
      id: `${i}`.padStart(24, "0"),
      name: `Studio ${i}`,
    }));
    render(<ExpenseDrawer {...base} vendors={many} />);
    await user.type(screen.getByLabelText("Search vendors"), "studio 11");
    expect(
      within(screen.getByLabelText(/^Vendor/))
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["No vendor", "Studio 11"]);
  });
});

describe("the Vendor column", () => {
  const noop = { onEdit: vi.fn(), onDelete: vi.fn(), onViewReceipt: vi.fn() };

  it("is hidden when no expense has a vendor", () => {
    render(<ExpenseTable items={[expense()]} {...noop} />);
    expect(screen.queryByRole("columnheader", { name: "Vendor" })).not.toBeInTheDocument();
  });

  it("links the vendor while it exists", () => {
    render(
      <ExpenseTable items={[expense({ vendorId: V1, vendorName: "Pixel & Frame" })]} {...noop} />,
    );
    expect(screen.getByRole("columnheader", { name: "Vendor" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pixel & Frame" })).toHaveAttribute(
      "href",
      `/vendors/${V1}`,
    );
  });

  it("shows the saved name without a link once the vendor was deleted", () => {
    render(
      <>
        <ExpenseTable items={[expense({ vendorName: "Gone Studio" })]} {...noop} />
        <ExpenseCards items={[expense({ vendorName: "Gone Studio" })]} {...noop} />
      </>,
    );
    expect(screen.getByRole("columnheader", { name: "Vendor" })).toBeInTheDocument();
    expect(screen.getAllByText("Gone Studio").length).toBeGreaterThan(0);
    expect(screen.queryByRole("link", { name: "Gone Studio" })).not.toBeInTheDocument();
  });

  it("is a dash for a row without a vendor beside one with", () => {
    render(
      <ExpenseTable
        items={[
          expense({ vendorId: V1, vendorName: "Pixel & Frame" }),
          expense({ id: "c".repeat(24) }),
        ]}
        {...noop}
      />,
    );
    expect(screen.getByLabelText("No vendor")).toBeInTheDocument();
  });
});

describe("the Vendor filter", () => {
  const props = {
    query: "",
    events: [],
    vendors,
    payers: [],
    today: "2026-12-07",
    onQuery: vi.fn(),
    onChange: vi.fn(),
    onRemove: vi.fn(),
    onClear: vi.fn(),
  };

  it("lists the vendors and reports a choice", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ExpenseFilters {...props} filters={NO_FILTERS} onChange={onChange} />);
    expect(
      within(screen.getByLabelText("Vendor"))
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["All vendors", "Pixel & Frame", "Annapurna Caterers"]);
    await user.selectOptions(screen.getByLabelText("Vendor"), V2);
    expect(onChange).toHaveBeenCalledWith({ vendorId: V2 });
  });

  it("shows a chip with the vendor's name", () => {
    render(<ExpenseFilters {...props} filters={{ ...NO_FILTERS, vendorId: V1 }} />);
    expect(screen.getByText("Vendor: Pixel & Frame")).toBeInTheDocument();
  });

  it("is kept in the address bar and sent to the list and the export", () => {
    const f = parseExpenseFilters(new URLSearchParams(`vendor=${V1}`));
    expect(f.vendorId).toBe(V1);
    expect(expenseFiltersToQuery(f)).toBe(`vendor=${V1}`);
    expect(filterParams(f).get("vendorId")).toBe(V1);
    expect(filterChips(f, [], vendors).map((c) => c.label)).toEqual(["Vendor: Pixel & Frame"]);
    expect(parseExpenseFilters(new URLSearchParams("vendor=nope")).vendorId).toBeUndefined();
    expect(dropUnknownVendor({ ...f, vendorId: FOREIGN }, vendors).vendorId).toBeUndefined();
    expect(dropUnknownVendor(f, vendors).vendorId).toBe(V1);
  });

  it("reads a vendor id in upper case as the same vendor", () => {
    const id = "ab".repeat(12);
    const f = parseExpenseFilters(new URLSearchParams(`vendor=${id.toUpperCase()}`));
    expect(dropUnknownVendor(f, [{ id }]).vendorId).toBe(id);
  });

  it("counts a deleted vendor's saved name as having a vendor", () => {
    expect(hasAnyVendor([{ vendorName: "Gone" }])).toBe(true);
    expect(hasAnyVendor([{}])).toBe(false);
  });
});

describe("the Add payment link from a vendor's page", () => {
  const params = (s: string) => new URLSearchParams(s);

  it("opens only for one of this wedding's vendors", () => {
    expect(resolveAutoAdd(params(`addExpense=1&vendorId=${V1}`), vendors)).toEqual({
      vendorId: V1,
    });
    expect(resolveAutoAdd(params(`addExpense=1&vendorId=${V1.toUpperCase()}`), vendors)).toEqual({
      vendorId: V1,
    });
  });

  it("is ignored for another wedding's vendor, a malformed id or a missing flag", () => {
    expect(resolveAutoAdd(params(`addExpense=1&vendorId=${FOREIGN}`), vendors)).toBeUndefined();
    expect(resolveAutoAdd(params("addExpense=1&vendorId=nope"), vendors)).toBeUndefined();
    expect(resolveAutoAdd(params("addExpense=1"), vendors)).toBeUndefined();
    expect(resolveAutoAdd(params(`vendorId=${V1}`), vendors)).toBeUndefined();
    expect(resolveAutoAdd(params(`addExpense=0&vendorId=${V1}`), vendors)).toBeUndefined();
  });

  const summary: ExpenseSummary = {
    totalPaise: 0,
    count: 0,
    lastDate: null,
    byCategory: [],
    byEvent: [],
    byPaidBy: [],
  };
  const list: ExpenseList = { items: [expense()], totalPaise: 12_000_000, count: 1 };
  const view = (autoAdd?: { vendorId: string }) =>
    render(
      <ExpensesView
        initial={{ list, filters: NO_FILTERS, cursors: [undefined] }}
        summary={{ ...summary, count: 1 }}
        events={[]}
        vendors={vendors}
        autoAdd={autoAdd}
        payers={[]}
        today="2026-12-07"
      />,
    );

  it("opens the Add panel with the vendor chosen", () => {
    view({ vendorId: V1 });
    expect(screen.getByRole("heading", { name: "Add expense" })).toBeInTheDocument();
    expect(within(screen.getByRole("dialog")).getByLabelText(/^Vendor/)).toHaveValue(V1);
  });

  it("is used once: a later Add expense starts with no vendor", async () => {
    // jsdom lays nothing out, so every element would count as hidden to the focus return.
    const shown = vi
      .spyOn(HTMLElement.prototype, "offsetParent", "get")
      .mockImplementation(function (this: HTMLElement) {
        return this.parentElement;
      });
    const user = userEvent.setup();
    view({ vendorId: V1 });
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    // Focus goes back to Add expense, as when the panel is opened by hand.
    const add = screen.getAllByRole("button", { name: /Add expense/ })[0]!;
    await waitFor(() => expect(add).toHaveFocus());
    await user.click(add);
    expect(within(screen.getByRole("dialog")).getByLabelText(/^Vendor/)).toHaveValue("");
    shown.mockRestore();
  });

  it("drops the link from the address bar so a reload does not open it again", () => {
    window.history.replaceState(null, "", `/money?addExpense=1&vendorId=${V1}`);
    view({ vendorId: V1 });
    expect(window.location.search).not.toMatch(/addExpense|vendorId/);
    window.history.replaceState(null, "", "/");
  });

  it("opens nothing without it", () => {
    view();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
