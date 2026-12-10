// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DeleteVendorModal } from "@/components/vendors/DeleteVendorModal";
import { VendorDetailView } from "@/components/vendors/VendorDetailView";
import { VendorDrawer } from "@/components/vendors/VendorDrawer";
import { StatusChips, VendorSummaryCards } from "@/components/vendors/VendorParts";
import { VendorCards, VendorTable } from "@/components/vendors/VendorRows";
import { FindVendorsSoon, VendorsEmpty } from "@/components/vendors/VendorStates";
import { VendorsView } from "@/components/vendors/VendorsView";
import { NO_FILTERS } from "@/modules/vendors/format";
import type {
  VendorDetail,
  VendorItem,
  VendorList,
  VendorOptions,
  VendorSummary,
} from "@/modules/vendors/types";

// Component tests for the Vendors pages. The API is a fake `fetch`: no network, no database.

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push }),
}));

const EVENT = "e".repeat(24);
const events = [
  { id: EVENT, name: "Haldi" },
  { id: "f".repeat(24), name: "Reception" },
];

const vendor = (extra: Partial<VendorItem> = {}): VendorItem => ({
  id: "a".repeat(24),
  name: "Pixel & Frame",
  category: "photography",
  city: "Hyderabad",
  contactPerson: "Arjun Rao",
  phone: "+91 98490 11223",
  status: "booked",
  quotePaise: 24_000_000,
  eventIds: [],
  eventNames: [],
  sharedWithCommunity: false,
  paidPaise: 12_000_000,
  leftToPayPaise: 12_000_000,
  ...extra,
});

const detail = (extra: Partial<VendorDetail> = {}): VendorDetail => ({
  ...vendor(),
  expenses: [],
  expenseCount: 0,
  ...extra,
});

const statusCounts = { shortlisted: 3, contacted: 2, booked: 5, rejected: 2 };
const list = (items: VendorItem[], extra: Partial<VendorList> = {}): VendorList => ({
  items,
  count: items.length,
  statusCounts,
  ...extra,
});
const summary: VendorSummary = {
  vendorCount: 12,
  bookedCount: 5,
  totalQuotesPaise: 146_000_000,
  totalPaidPaise: 62_000_000,
};
const options: VendorOptions = {
  cities: ["Chennai", "Hyderabad"],
  categories: ["catering", "photography"],
};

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
  push.mockReset();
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

describe("summary cards and status chips", () => {
  it("shows the four numbers in rupees with Indian grouping", () => {
    render(<VendorSummaryCards summary={summary} />);
    expect(screen.getByText("Vendors").nextSibling).toHaveTextContent("12");
    expect(screen.getByText("Booked").nextSibling).toHaveTextContent("5");
    expect(screen.getByText("Quotes received").nextSibling).toHaveTextContent("₹14,60,000");
    expect(screen.getByText("Paid so far").nextSibling).toHaveTextContent("₹6,20,000");
  });

  it("shows each status with its count, All as the sum, and reports a choice", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatusChips counts={statusCounts} onChange={onChange} />);
    expect(screen.getByRole("button", { name: "All (12)" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "Booked (5)" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Booked (5)" }));
    expect(onChange).toHaveBeenCalledWith("booked");
  });
});

describe("the rows", () => {
  const items = [
    vendor({
      sharedWithCommunity: true,
      eventNames: ["Sangeet", "Muhurtham", "Reception"],
    }),
    vendor({
      id: "b".repeat(24),
      name: "Marigold Studio",
      status: "rejected",
      quotePaise: undefined,
      paidPaise: 0,
      contactPerson: undefined,
      phone: undefined,
    }),
  ];

  it("shows the Shared chip, dashes, events with +N, and a muted Rejected", () => {
    render(<VendorTable items={items} onEdit={vi.fn()} onDelete={vi.fn()} />);
    const rows = screen.getAllByRole("row");
    const first = within(rows[1]!);
    expect(first.getByText("Shared")).toBeInTheDocument();
    expect(first.getByText("₹2,40,000")).toBeInTheDocument();
    expect(first.getByText("₹1,20,000")).toBeInTheDocument();
    expect(first.getByText("Sangeet, Muhurtham")).toBeInTheDocument();
    expect(first.getByText("+1")).toBeInTheDocument();
    expect(first.getByText("Booked")).toHaveClass("bg-lilac");
    const second = within(rows[2]!);
    expect(second.queryByText("Shared")).not.toBeInTheDocument();
    expect(second.getByText("Rejected")).toHaveClass("text-ink-secondary");
    // Quote, paid, contact and events are all dashes.
    expect(second.getAllByLabelText("None").length).toBeGreaterThanOrEqual(4);
  });

  it("has headers with scope and a link to each vendor", () => {
    render(<VendorTable items={items} onEdit={vi.fn()} onDelete={vi.fn()} />);
    for (const header of screen.getAllByRole("columnheader")) {
      expect(header).toHaveAttribute("scope", "col");
    }
    expect(screen.getByRole("link", { name: "Pixel & Frame" })).toHaveAttribute(
      "href",
      `/vendors/${"a".repeat(24)}`,
    );
  });

  it("opens a vendor by clicking its row, but not by clicking the menu", async () => {
    const user = userEvent.setup();
    render(<VendorTable items={items} onEdit={vi.fn()} onDelete={vi.fn()} />);
    await user.click(screen.getByText("Arjun Rao"));
    expect(push).toHaveBeenCalledWith(`/vendors/${"a".repeat(24)}`);
    push.mockReset();
    await user.click(screen.getAllByRole("button", { name: /More actions for/ })[0]!);
    expect(push).not.toHaveBeenCalled();
  });

  it("stacks as cards on a phone", () => {
    render(<VendorCards items={items} onEdit={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByText("Marigold Studio")).toBeInTheDocument();
    expect(screen.getAllByText("Shared")).toHaveLength(1);
    expect(screen.getAllByText("Photography")).toHaveLength(2);
  });
});

describe("empty and placeholder states", () => {
  it("shows the empty state with both buttons", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    render(<VendorsEmpty onAdd={onAdd} />);
    expect(screen.getByRole("heading", { name: "No vendors yet" })).toBeInTheDocument();
    expect(
      screen.getByText("Find photographers, caterers and more, or add the ones you already know."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Find vendors" })).toHaveAttribute(
      "href",
      "/vendors/find",
    );
    await user.click(screen.getByRole("button", { name: "Add vendor" }));
    expect(onAdd).toHaveBeenCalled();
  });

  it("says Find vendors arrives in the next update", () => {
    render(<FindVendorsSoon />);
    expect(screen.getByText("Find vendors arrives in the next update.")).toBeInTheDocument();
  });
});

describe("VendorsView", () => {
  const view = (initialList: VendorList, s: VendorSummary = summary) =>
    render(
      <VendorsView
        initial={{ list: initialList, filters: NO_FILTERS }}
        summary={s}
        options={options}
        events={events}
      />,
    );

  it("shows the empty state when there are no vendors at all", () => {
    view(list([], { statusCounts: { shortlisted: 0, contacted: 0, booked: 0, rejected: 0 } }), {
      ...summary,
      vendorCount: 0,
    });
    expect(screen.getByRole("heading", { name: "No vendors yet" })).toBeInTheDocument();
    expect(screen.queryByRole("search", { name: "Filter vendors" })).not.toBeInTheDocument();
  });

  it("shows 25 rows a page, with where it is up to, and pages in the browser", async () => {
    const user = userEvent.setup();
    const many = Array.from({ length: 30 }, (_, i) =>
      vendor({ id: `${i}`.padStart(24, "0"), name: `Vendor ${String(i).padStart(2, "0")}` }),
    );
    view(list(many));
    expect(screen.getByText("Showing 1–25 of 30")).toBeInTheDocument();
    expect(screen.queryByText("Vendor 25")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Showing 26–30 of 30")).toBeInTheDocument();
    expect(window.location.search).toBe("?page=2");
    // Paging never calls the API: it already sent every vendor.
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });

  it("going Back to a later page keeps it while the longer list loads", async () => {
    const user = userEvent.setup();
    const many = Array.from({ length: 30 }, (_, i) =>
      vendor({ id: `${i}`.padStart(24, "0"), name: `Vendor ${String(i).padStart(2, "0")}` }),
    );
    view(list(many));
    await user.click(screen.getByRole("button", { name: "Next" }));
    fetchMock.mockResolvedValueOnce(reply(200, list([vendor()])));
    await user.click(screen.getByRole("button", { name: "Booked (5)" }));
    expect(await screen.findByText("Showing 1–1 of 1")).toBeInTheDocument();

    // Back: the address says page 2 again, but the short list is still on screen while it loads.
    let answer: (value: unknown) => void = () => {};
    fetchMock.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    window.history.replaceState(null, "", "/?page=2");
    window.dispatchEvent(new PopStateEvent("popstate"));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(window.location.search).toBe("?page=2");

    answer(reply(200, list(many)));
    expect(await screen.findByText("Showing 26–30 of 30")).toBeInTheDocument();
    expect(window.location.search).toBe("?page=2");
  });

  it("filters by status through the API, shows a chip, and clears it", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(reply(200, list([vendor()], { count: 1 })));
    view(list([vendor(), vendor({ id: "b".repeat(24), name: "Other", status: "contacted" })]));
    await user.click(screen.getByRole("button", { name: "Booked (5)" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(String(fetchMock.mock.calls[0]![0])).toBe("/api/vendors?status=booked");
    expect(window.location.search).toBe("?status=booked");
    expect(await screen.findByText("Status: Booked")).toBeInTheDocument();
    expect(screen.getByText("Showing 1–1 of 1")).toBeInTheDocument();

    fetchMock.mockResolvedValue(reply(200, list([vendor()])));
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    await waitFor(() => expect(screen.queryByText("Status: Booked")).not.toBeInTheDocument());
    expect(window.location.search).toBe("");
  });

  it("fills the category and city dropdowns from the wedding's own values", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(reply(200, list([vendor()])));
    view(list([vendor()]));
    const city = screen.getByLabelText("City");
    expect(
      within(city)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["All cities", "Chennai", "Hyderabad"]);
    await user.selectOptions(screen.getByLabelText("Category"), "catering");
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(String(fetchMock.mock.calls[0]![0])).toContain("category=catering");
    expect(await screen.findByText("Category: Catering")).toBeInTheDocument();
  });

  it("tells filters that match nothing apart from no vendors", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(reply(200, list([], { count: 0 })));
    view(list([vendor()]));
    await user.click(screen.getByRole("button", { name: "Booked (5)" }));
    expect(
      await screen.findByRole("heading", { name: "No vendors match these filters" }),
    ).toBeVisible();
    expect(screen.queryByRole("heading", { name: "No vendors yet" })).not.toBeInTheDocument();
  });

  it("offers a retry when the list cannot be loaded", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      reply(500, { error: { code: "SERVER_ERROR", message: "Oops." } }),
    );
    view(list([vendor()]));
    await user.click(screen.getByRole("button", { name: "Booked (5)" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Oops.");
    fetchMock.mockResolvedValue(reply(200, list([vendor()])));
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  });

  it("shows a quiet error when the Excel export fails", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(
      reply(500, { error: { code: "SERVER_ERROR", message: "Could not make the file." } }),
    );
    view(list([vendor()]));
    await user.click(screen.getByRole("button", { name: "Export to Excel" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not make the file.");
    expect(fetchMock.mock.calls[0]![0]).toBe("/api/vendors/export");
  });

  it("adds a vendor, then reloads the list and the numbers", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(async (url: string, init?: { method?: string }) => {
      if (init?.method === "POST") return reply(201, { vendor: vendor() });
      if (url.startsWith("/api/vendors/summary"))
        return reply(200, { ...summary, vendorCount: 13 });
      if (url.startsWith("/api/vendors/options")) return reply(200, options);
      return reply(200, list([vendor()], { count: 13 }));
    });
    view(list([vendor()]));
    await user.click(screen.getAllByRole("button", { name: "Add vendor" })[0]!);
    const panel = within(screen.getByRole("dialog"));
    await user.type(panel.getByLabelText(/^Name/), "New Studio");
    await user.selectOptions(panel.getByLabelText("Category"), "photography");
    await user.type(panel.getByLabelText(/^City/), "Hyderabad");
    await user.click(panel.getByRole("button", { name: "Save vendor" }));
    await waitFor(() => expect(sentTo("/api/vendors", "POST")).toHaveLength(1));
    expect(await screen.findByText("Vendor added.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("Vendors").nextSibling).toHaveTextContent("13"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("VendorDrawer", () => {
  const base = { events, onSaved: vi.fn(), onClose: vi.fn() };

  async function fillRequired(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByLabelText(/^Name/), "Pixel & Frame");
    await user.selectOptions(screen.getByLabelText("Category"), "photography");
    await user.type(screen.getByLabelText(/^City/), "Hyderabad");
  }

  beforeEach(() => {
    base.onSaved.mockReset();
    base.onClose.mockReset();
  });

  it("shows the muted errors for the required fields without calling the API", async () => {
    const user = userEvent.setup();
    render(<VendorDrawer {...base} />);
    await user.click(screen.getByRole("button", { name: "Save vendor" }));
    expect(screen.getByText("Enter the vendor's name.")).toBeInTheDocument();
    expect(screen.getByText("Choose a category.")).toBeInTheDocument();
    expect(screen.getByText("Enter the city.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/^Name/)).toHaveFocus();
  });

  it("states the https rule, refuses a link without it and does not add one", async () => {
    const user = userEvent.setup();
    render(<VendorDrawer {...base} />);
    expect(screen.getAllByText("Starts with https://")).toHaveLength(2);
    await fillRequired(user);
    await user.type(screen.getByLabelText(/Website or Instagram link/), "pixelframe.in");
    await user.click(screen.getByRole("button", { name: "Save vendor" }));
    expect(
      screen.getByText("Enter a full web address starting with https://."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Website or Instagram link/)).toHaveValue("pixelframe.in");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses a zero quote and more than two decimals", async () => {
    const user = userEvent.setup();
    render(<VendorDrawer {...base} />);
    await fillRequired(user);
    await user.type(screen.getByLabelText("Quote amount (₹)"), "0");
    await user.click(screen.getByRole("button", { name: "Save vendor" }));
    expect(screen.getByText("Enter an amount greater than zero.")).toBeInTheDocument();
    await user.clear(screen.getByLabelText("Quote amount (₹)"));
    await user.type(screen.getByLabelText("Quote amount (₹)"), "10.123");
    await user.click(screen.getByRole("button", { name: "Save vendor" }));
    expect(screen.getByText("Use at most 2 decimals.")).toBeInTheDocument();
  });

  it("sends everything as paise, status and events, and the share flag", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(reply(201, { vendor: vendor() }));
    render(<VendorDrawer {...base} />);
    await fillRequired(user);
    await user.type(screen.getByLabelText(/^Phone/), "9848012345");
    await user.click(screen.getByLabelText("Booked"));
    await user.type(screen.getByLabelText("Quote amount (₹)"), "2,40,000");
    await user.type(screen.getByLabelText(/What the quote covers/), "2 events");
    await user.click(screen.getByLabelText("Haldi"));
    expect(
      screen.getByText(
        "Shares only the business name, category, city, phone and links. Your quote, notes and payments stay private.",
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByLabelText("Share with other couples"));
    await user.click(screen.getByRole("button", { name: "Save vendor" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [body] = sentTo("/api/vendors", "POST");
    expect(body).toMatchObject({
      name: "Pixel & Frame",
      category: "photography",
      city: "Hyderabad",
      phone: "9848012345",
      status: "booked",
      quotePaise: 24_000_000,
      quoteNote: "2 events",
      eventIds: [EVENT],
      sharedWithCommunity: true,
    });
    expect(body.mapsLink).toBeUndefined();
    await waitFor(() => expect(base.onSaved).toHaveBeenCalled());
  });

  it("sends the share flag as false when it is not ticked", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(reply(201, { vendor: vendor() }));
    render(<VendorDrawer {...base} />);
    await fillRequired(user);
    await user.click(screen.getByRole("button", { name: "Save vendor" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(sentTo("/api/vendors", "POST")[0].sharedWithCommunity).toBe(false);
  });

  it("will not share without a phone or a map link", async () => {
    const user = userEvent.setup();
    render(<VendorDrawer {...base} />);
    await fillRequired(user);
    await user.click(screen.getByLabelText("Share with other couples"));
    await user.click(screen.getByRole("button", { name: "Save vendor" }));
    expect(
      screen.getByText("Add a phone number or a Google Maps link before sharing."),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows the server's message under the field it names", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(
      reply(400, {
        error: {
          code: "VALIDATION_FAILED",
          message: "Some fields need fixing.",
          fields: {
            quotePaise: "Enter an amount from ₹0.01 to ₹100 crore, with up to 2 decimals.",
          },
        },
      }),
    );
    render(<VendorDrawer {...base} />);
    await fillRequired(user);
    await user.click(screen.getByRole("button", { name: "Save vendor" }));
    expect(await screen.findByText(/Enter an amount from ₹0.01/)).toBeInTheDocument();
    expect(screen.getByLabelText("Quote amount (₹)")).toHaveAttribute("aria-invalid", "true");
    expect(base.onSaved).not.toHaveBeenCalled();
  });

  it("edits with PATCH and clears an emptied field with null", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(reply(200, { vendor: vendor() }));
    render(
      <VendorDrawer
        {...base}
        vendor={vendor({ contactPerson: "Arjun Rao", quotePaise: 24_000_000 })}
        onDelete={vi.fn()}
      />,
    );
    expect(screen.getByLabelText("Quote amount (₹)")).toHaveValue("2,40,000");
    await user.clear(screen.getByLabelText(/^Contact person/));
    await user.clear(screen.getByLabelText("Quote amount (₹)"));
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [body] = sentTo(`/api/vendors/${"a".repeat(24)}`, "PATCH");
    expect(body.contactPerson).toBeNull();
    expect(body.quotePaise).toBeNull();
    expect(screen.queryByRole("button", { name: "Save vendor" })).not.toBeInTheDocument();
  });

  it("asks before throwing away typing, and Escape closes an untouched panel", async () => {
    const user = userEvent.setup();
    render(<VendorDrawer {...base} />);
    await user.keyboard("{Escape}");
    expect(base.onClose).toHaveBeenCalledTimes(1);
    base.onClose.mockReset();
    await user.type(screen.getByLabelText(/^Name/), "x");
    await user.keyboard("{Escape}");
    expect(base.onClose).not.toHaveBeenCalled();
    expect(screen.getByText("Discard your changes?")).toBeInTheDocument();
  });

  it("offers Delete vendor only when editing", () => {
    const { rerender } = render(<VendorDrawer {...base} onDelete={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Delete vendor" })).not.toBeInTheDocument();
    rerender(<VendorDrawer {...base} vendor={vendor()} onDelete={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Delete vendor" })).toBeInTheDocument();
  });
});

describe("DeleteVendorModal", () => {
  const modal = (v: Partial<VendorItem>) =>
    render(
      <DeleteVendorModal vendor={{ ...vendor(), ...v }} onClose={vi.fn()} onDeleted={vi.fn()} />,
    );
  const sharedLine = "It will also be removed from the shared list for other couples.";

  it("says what stays in Money, and nothing more for a vendor that is not shared", () => {
    modal({});
    expect(screen.getByRole("heading", { name: "Delete this vendor?" })).toBeInTheDocument();
    expect(
      screen.getByText(
        "Pixel & Frame will be removed. Expenses you recorded for them stay in Money.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Keep vendor" })).toBeInTheDocument();
    expect(screen.queryByText(new RegExp(sharedLine))).not.toBeInTheDocument();
  });

  it("adds the shared line when no other couple shares it", () => {
    modal({ sharedWithCommunity: true, otherCouplesShare: false });
    expect(screen.getByText(new RegExp(sharedLine))).toBeInTheDocument();
  });

  it("says nothing about the shared list when another couple shares it too", () => {
    modal({ sharedWithCommunity: true, otherCouplesShare: true });
    expect(screen.queryByText(new RegExp(sharedLine))).not.toBeInTheDocument();
  });

  it("deletes in the muted maroon and reports it", async () => {
    const user = userEvent.setup();
    const onDeleted = vi.fn();
    fetchMock.mockResolvedValue({ ...reply(204, null), json: async () => null });
    render(<DeleteVendorModal vendor={vendor()} onClose={vi.fn()} onDeleted={onDeleted} />);
    const button = screen.getByRole("button", { name: "Delete vendor" });
    expect(button).toHaveClass("bg-error");
    await user.click(button);
    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0]![0]).toBe(`/api/vendors/${"a".repeat(24)}`);
  });
});

describe("VendorDetailView", () => {
  const view = (v: VendorDetail) => render(<VendorDetailView vendor={v} events={events} />);
  const expenses = [
    {
      id: "1".repeat(24),
      date: "2026-12-02",
      amountPaise: 12_000_000,
      category: "photography_video" as const,
      eventName: "Muhurtham",
      note: "Advance booking",
      paidBy: "Radha",
      mode: "upi" as const,
    },
  ];

  it("shows the name with status and category, and the back link", () => {
    view(detail());
    expect(screen.getByRole("heading", { level: 1, name: "Pixel & Frame" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All vendors" })).toHaveAttribute("href", "/vendors");
    expect(screen.getByText("Booked")).toBeInTheDocument();
  });

  it("shows no quote yet, with Add quote opening the edit panel, and no payments", async () => {
    const user = userEvent.setup();
    view(detail({ quotePaise: undefined, leftToPayPaise: undefined, paidPaise: 0 }));
    expect(screen.getByText("No quote recorded yet")).toBeInTheDocument();
    expect(screen.getByText("No payments yet")).toBeInTheDocument();
    // As in the design: nothing paid and no quote shows only "No payments yet".
    expect(screen.queryByText(/Paid so far/)).not.toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.queryByText(/Left to pay/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add quote" }));
    expect(screen.getByRole("heading", { name: "Edit vendor" })).toBeInTheDocument();
  });

  it("shows paid, left to pay and a bar when partly paid, with the payments", () => {
    view(detail({ expenses, expenseCount: 1 }));
    expect(screen.getByText("₹2,40,000", { selector: "p" })).toBeInTheDocument();
    expect(screen.getByText(/Paid so far/)).toHaveTextContent("₹1,20,000");
    expect(screen.getByText(/Left to pay/)).toHaveTextContent("₹1,20,000");
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");
    expect(screen.getByText("2 Dec 2026 · Muhurtham")).toBeInTheDocument();
    expect(screen.getByText("Advance booking")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /View ₹1,20,000 payment/ })).toHaveAttribute(
      "href",
      // That payment's day for this vendor, not every payment the vendor has.
      `/money?vendor=${"a".repeat(24)}&from=2026-12-02&to=2026-12-02`,
    );
  });

  it("says how much more was paid than the quote, never a negative number", () => {
    view(
      detail({
        quotePaise: 10_000_000,
        paidPaise: 12_500_000,
        leftToPayPaise: 0,
        expenses,
        expenseCount: 1,
      }),
    );
    expect(screen.getByText("Paid ₹25,000 more than the quote")).toBeInTheDocument();
    // Same layout as a paid-up vendor: nothing left, a full bar (never past 100), then the note.
    expect(screen.getByText(/Left to pay/)).toHaveTextContent("Left to pay ₹0");
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "100");
    expect(document.body.textContent).not.toMatch(/-₹|−₹/);
  });

  it("shows the saved details at once, even if the reload after an edit fails", async () => {
    const user = userEvent.setup();
    const { contactPerson: _cleared, ...rest } = vendor({ quotePaise: 30_000_000 });
    void _cleared;
    fetchMock.mockImplementation(async (_url: string, init?: RequestInit) =>
      init?.method === "PATCH"
        ? reply(200, { vendor: rest })
        : Promise.reject(new TypeError("Failed to fetch")),
    );
    view(detail());
    expect(screen.getByText("Arjun Rao")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Edit" }));
    const quote = screen.getByLabelText(/Quote amount/);
    await user.clear(quote);
    await user.type(quote, "3,00,000");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Vendor updated.")).toBeInTheDocument();
    expect(screen.getByText("₹3,00,000", { selector: "p" })).toBeInTheDocument();
    // A field the edit cleared goes too: the saved vendor replaces the old one.
    expect(screen.queryByText("Arjun Rao")).not.toBeInTheDocument();
  });

  it("spaces No payments yet below the bar when there is a quote", () => {
    view(detail({ expenses: [], expenseCount: 0, paidPaise: 0 }));
    expect(screen.getByText("No payments yet")).toHaveClass("mt-5", "text-sm");
  });

  it("links Add payment to the Money page with this vendor", () => {
    view(detail());
    expect(screen.getByRole("link", { name: "Add payment" })).toHaveAttribute(
      "href",
      `/money?addExpense=1&vendorId=${"a".repeat(24)}`,
    );
  });

  it("hides the map and website buttons when those links are missing", () => {
    view(detail());
    expect(screen.queryByRole("link", { name: /View on Google Maps/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Visit website/ })).not.toBeInTheDocument();
  });

  it("opens the map and website in a new tab, safely", () => {
    view(
      detail({
        mapsLink: "https://maps.app.goo.gl/abc",
        websiteLink: "https://pixelframe.in",
      }),
    );
    for (const name of [/View on Google Maps/, /Visit website/]) {
      const link = screen.getByRole("link", { name });
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
    // The same two links in the Details card.
    for (const link of screen
      .getAllByRole("link")
      .filter((l) => l.getAttribute("href")?.startsWith("https://"))) {
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
  });

  it("never turns a stored link that is not https into a link", () => {
    view(detail({ websiteLink: "javascript:alert(1)", mapsLink: "http://maps.google.com" }));
    expect(document.querySelector('a[href^="javascript:"]')).toBeNull();
    expect(screen.queryByRole("link", { name: /Visit website/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /View on Google Maps/ })).not.toBeInTheDocument();
  });

  it("has tel and mailto links, and says whether the vendor is shared", () => {
    view(detail({ email: "hello@pixelframe.in", sharedWithCommunity: true }));
    expect(screen.getByRole("link", { name: "+91 98490 11223" })).toHaveAttribute(
      "href",
      "tel:+919849011223",
    );
    expect(screen.getByRole("link", { name: "hello@pixelframe.in" })).toHaveAttribute(
      "href",
      "mailto:hello@pixelframe.in",
    );
    expect(screen.getByText("Shared with other couples").nextSibling).toHaveTextContent("Yes");
  });

  it("shows events served and notes only when there are some", () => {
    const { unmount } = view(detail());
    expect(screen.queryByRole("heading", { name: "Events served" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Notes" })).not.toBeInTheDocument();
    unmount();
    view(detail({ eventNames: ["Haldi"], notes: "Includes drone" }));
    expect(screen.getByRole("heading", { name: "Events served" })).toBeInTheDocument();
    expect(screen.getByText("Includes drone")).toBeInTheDocument();
  });

  it("deletes through the confirmation and goes back to the list", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue({ ...reply(204, null), json: async () => null });
    view(detail());
    await user.click(screen.getByRole("button", { name: "Delete" }));
    await user.click(screen.getByRole("button", { name: "Delete vendor" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/vendors"));
  });
});
