// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StatCards } from "@/components/dashboard/StatCards";
import { ExpenseDrawer } from "@/components/money/ExpenseDrawer";
import { ExpenseCards, ExpenseTable } from "@/components/money/ExpenseRows";
import { ReceiptViewer } from "@/components/money/receipt/ReceiptViewer";
import {
  BLOCKED_MESSAGE,
  blockedMessage,
  FAILED_MESSAGE,
} from "@/components/money/receipt/useReceiptUpload";
import {
  ImageError,
  RECEIPT_COMPRESSION,
  TOO_LARGE_MESSAGE,
  UNREADABLE_MESSAGE,
} from "@/lib/image-compress";
import type { Dashboard } from "@/modules/dashboard/types";
import type { ExpenseItem } from "@/modules/money/types";

const compress = vi.hoisted(() => vi.fn());
vi.mock("@/lib/image-compress", async (original) => ({
  ...(await original<typeof import("@/lib/image-compress")>()),
  compressImage: compress,
}));

type Call = { method: string; url: string; body?: unknown };
let calls: Call[] = [];
/** What each fake endpoint answers; a test overrides what it needs. */
let answers: Record<string, () => Response | Promise<Response>>;

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
const expense = (extra: Partial<ExpenseItem> = {}): ExpenseItem => ({
  id: "e".repeat(24),
  amountPaise: 12_000_000,
  date: "2026-12-02",
  category: "decoration",
  paidBy: "Radha's father",
  mode: "upi",
  hasReceipt: false,
  createdBy: { id: "u".repeat(24), name: "Leela" },
  ...extra,
});
const withReceipt = () =>
  expense({
    hasReceipt: true,
    receiptFileId: "saved-file",
    receiptFileName: "mandap-receipt.jpg",
    receiptUploadedAt: "2026-12-02T10:00:00.000Z",
  });

beforeEach(() => {
  calls = [];
  compress.mockReset().mockResolvedValue(new Blob(["jpeg"], { type: "image/jpeg" }));
  answers = {
    "POST /api/files/upload-url": () =>
      json(
        {
          fileId: "new-file",
          uploadUrl: "https://storage.test/put",
          headers: { "Content-Type": "image/jpeg" },
        },
        201,
      ),
    "PUT https://storage.test/put": () => new Response(null, { status: 200 }),
    "POST /api/files/new-file/confirm": () => json({ file: {} }),
    "GET /api/files/saved-file/download-url": () => json({ url: "https://storage.test/view" }),
    "DELETE /api/files/new-file": () => new Response(null, { status: 204 }),
    "POST /api/expenses": () => json({ expense: expense() }, 201),
    [`PATCH /api/expenses/${"e".repeat(24)}`]: () => json({ expense: expense() }),
  };
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET";
    calls.push({
      method,
      url,
      body: typeof init.body === "string" ? JSON.parse(init.body) : init.body,
    });
    const answer = answers[`${method} ${url}`];
    if (!answer) throw new Error(`unexpected ${method} ${url}`);
    return answer();
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const base = { events: [], payers: [], today: "2026-12-07", onClose: vi.fn() };
const file = new File(["raw"], "IMG_0042.HEIC", { type: "image/heic" });
const pick = () =>
  fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [file] } });
const called = (method: string, url: string) =>
  calls.filter((c) => c.method === method && c.url === url);
const ready = () => screen.findByText("Ready. It is saved with the expense.");

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Amount"), "500");
  await user.selectOptions(screen.getByLabelText("Category"), "decoration");
  await user.type(screen.getByLabelText("Paid by"), "Leela");
  await user.click(screen.getByLabelText("UPI"));
}

describe("adding a receipt in the panel", () => {
  it("shrinks, uploads and confirms the photo, then saves the expense with its id", async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    const view = render(<ExpenseDrawer {...base} onSaved={onSaved} />);
    await fill(user);
    pick();
    expect(await ready()).toBeInTheDocument();
    expect(compress).toHaveBeenCalledWith(file, undefined, RECEIPT_COMPRESSION);
    expect(called("POST", "/api/files/upload-url")[0]!.body).toEqual({
      purpose: "receipt",
      contentType: "image/jpeg",
      sizeBytes: 4,
      fileName: "IMG_0042.jpg",
    });
    expect(called("PUT", "https://storage.test/put")).toHaveLength(1);
    expect(called("POST", "/api/files/new-file/confirm")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Save expense" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(called("POST", "/api/expenses")[0]!.body).toMatchObject({ receiptFileId: "new-file" });
    view.unmount();
    expect(called("DELETE", "/api/files/new-file")).toHaveLength(0);
  });

  it("holds Save while uploading, and Remove photo lets you save without it", async () => {
    const user = userEvent.setup();
    compress.mockReturnValue(new Promise(() => {}));
    render(<ExpenseDrawer {...base} onSaved={vi.fn()} />);
    await fill(user);
    pick();
    expect(await screen.findByText("Preparing…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Uploading photo…" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Remove photo" }));
    await user.click(screen.getByRole("button", { name: "Save expense" }));
    await waitFor(() => expect(called("POST", "/api/expenses")).toHaveLength(1));
    expect(called("POST", "/api/expenses")[0]!.body).not.toHaveProperty("receiptFileId");
  });

  it.each([
    ["unreadable", UNREADABLE_MESSAGE],
    ["too-large", TOO_LARGE_MESSAGE],
  ] as const)("shows the %s message with no retry", async (kind, message) => {
    compress.mockRejectedValue(new ImageError(kind, message));
    render(<ExpenseDrawer {...base} onSaved={vi.fn()} />);
    pick();
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it("offers a retry when storage refuses, leaving the unfinished file to the cleanup", async () => {
    const user = userEvent.setup();
    const good = answers["PUT https://storage.test/put"]!;
    answers["PUT https://storage.test/put"] = () => new Response(null, { status: 403 });
    render(<ExpenseDrawer {...base} onSaved={vi.fn()} />);
    pick();
    expect(await screen.findByRole("alert")).toHaveTextContent(FAILED_MESSAGE);
    expect(called("DELETE", "/api/files/new-file")).toHaveLength(0);
    answers["PUT https://storage.test/put"] = good;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await ready()).toBeInTheDocument();
  });

  it("does not delete the record of a photo still on its way, which storage may yet write", async () => {
    const user = userEvent.setup();
    answers["PUT https://storage.test/put"] = () => new Promise<Response>(() => {});
    const view = render(<ExpenseDrawer {...base} onSaved={vi.fn()} />);
    pick();
    await waitFor(() => expect(called("PUT", "https://storage.test/put")).toHaveLength(1));
    await user.click(screen.getByRole("button", { name: "Remove photo" }));
    view.unmount();
    expect(called("DELETE", "/api/files/new-file")).toHaveLength(0);
  });

  it("deletes a photo that arrived despite being removed", async () => {
    const user = userEvent.setup();
    let arrive!: (res: Response) => void;
    answers["PUT https://storage.test/put"] = () => new Promise<Response>((r) => (arrive = r));
    render(<ExpenseDrawer {...base} onSaved={vi.fn()} />);
    pick();
    await waitFor(() => expect(called("PUT", "https://storage.test/put")).toHaveLength(1));
    await user.click(screen.getByRole("button", { name: "Remove photo" }));
    arrive(new Response(null, { status: 200 }));
    await waitFor(() => expect(called("DELETE", "/api/files/new-file")).toHaveLength(1));
    expect(called("POST", "/api/files/new-file/confirm")).toHaveLength(0);
  });

  it("explains a request the browser blocked", async () => {
    answers["PUT https://storage.test/put"] = () => Promise.reject(new TypeError("CORS"));
    render(<ExpenseDrawer {...base} onSaved={vi.fn()} />);
    pick();
    expect(await screen.findByRole("alert")).toHaveTextContent(BLOCKED_MESSAGE);
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save expense" })).toBeEnabled();
  });

  it("shows the server's own message, such as a full wedding", async () => {
    answers["POST /api/files/upload-url"] = () =>
      json({ error: { code: "STORAGE_FULL", message: "No room left." } }, 409);
    render(<ExpenseDrawer {...base} onSaved={vi.fn()} />);
    pick();
    expect(await screen.findByRole("alert")).toHaveTextContent("No room left.");
  });

  it("deletes the uploaded photo when the panel is discarded", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const view = render(<ExpenseDrawer {...base} onClose={onClose} onSaved={vi.fn()} />);
    pick();
    await ready();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: /Discard/ }));
    expect(onClose).toHaveBeenCalled();
    view.unmount();
    expect(called("DELETE", "/api/files/new-file")).toHaveLength(1);
  });
});

describe("the blocked-upload message", () => {
  const at = (url: string) => blockedMessage(new URL(url));

  it("points at the one local address the bucket allows", () => {
    for (const url of [
      "http://localhost:3001",
      "http://127.0.0.1:3000",
      "http://192.168.1.5:3000",
      "http://10.0.0.7:3000",
      "http://172.20.1.2:3000",
      "http://[::1]:3001",
    ]) {
      expect(at(url), url).toContain("http://localhost:3000");
    }
  });

  it("is the plain connection message everywhere else", () => {
    for (const url of [
      "http://localhost:3000",
      "https://makemymarriage.cyou",
      // A public address, or one outside the private ranges, is not "testing locally".
      "http://203.0.113.5",
      "http://172.32.0.1:3000",
    ]) {
      expect(at(url), url).toBe(BLOCKED_MESSAGE);
    }
  });
});

describe("a saved receipt in the Edit panel", () => {
  const edit = (onClose = vi.fn()) =>
    render(<ExpenseDrawer {...base} onClose={onClose} onSaved={vi.fn()} expense={withReceipt()} />);

  it("shows the name, date, View and Remove photo", () => {
    edit();
    expect(screen.getByText("mandap-receipt.jpg")).toBeInTheDocument();
    expect(screen.getByText("Uploaded 2 Dec 2026")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "View" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove photo" })).toHaveClass("text-error");
  });

  it("Remove photo applies only on Save", async () => {
    const user = userEvent.setup();
    edit();
    await user.click(screen.getByRole("button", { name: "Remove photo" }));
    expect(screen.getByText("The old photo is removed when you save.")).toBeInTheDocument();
    expect(calls.filter((c) => c.method !== "GET")).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(calls.some((c) => c.method === "PATCH")).toBe(true));
    expect(calls.find((c) => c.method === "PATCH")!.body).toMatchObject({ receiptFileId: null });
  });

  it("will not delete the old photo while its replacement has failed", async () => {
    const user = userEvent.setup();
    answers["PUT https://storage.test/put"] = () => new Response(null, { status: 403 });
    edit();
    await user.click(screen.getByRole("button", { name: "Remove photo" }));
    pick();
    await screen.findByRole("alert");
    expect(screen.getByText(/The old photo is removed when you save/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    expect(calls.some((c) => c.method === "PATCH")).toBe(false);
    // Removing the failed one is a clear choice to save with no photo.
    await user.click(screen.getByRole("button", { name: "Remove photo" }));
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(calls.some((c) => c.method === "PATCH")).toBe(true));
    expect(calls.find((c) => c.method === "PATCH")!.body).toMatchObject({ receiptFileId: null });
  });

  it("View opens the viewer, and Escape closes only the viewer", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    edit(onClose);
    await user.click(screen.getByRole("button", { name: "View" }));
    expect(screen.getByRole("dialog", { name: /^Receipt for/ })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: /^Receipt for/ })).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("ReceiptViewer", () => {
  const view = (onClose = vi.fn()) =>
    render(<ReceiptViewer fileId="saved-file" label="Receipt for flowers" onClose={onClose} />);

  it("loads a fresh link each time it opens", async () => {
    const first = view();
    expect(screen.getByRole("status")).toHaveTextContent("Loading photo…");
    const img = await screen.findByRole("img", { name: "Receipt for flowers" });
    expect(img).toHaveAttribute("src", "https://storage.test/view");
    fireEvent.load(img);
    expect(screen.queryByRole("status")).toBeNull();
    first.unmount();
    view();
    await screen.findByRole("img");
    expect(called("GET", "/api/files/saved-file/download-url")).toHaveLength(2);
  });

  it("shows an error with a retry when the link or the image fails", async () => {
    const user = userEvent.setup();
    const good = answers["GET /api/files/saved-file/download-url"]!;
    answers["GET /api/files/saved-file/download-url"] = () =>
      json({ error: { code: "STORAGE_UNAVAILABLE", message: "x" } }, 503);
    view();
    expect(await screen.findByRole("alert")).toHaveTextContent("couldn’t open this photo");
    answers["GET /api/files/saved-file/download-url"] = good;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    fireEvent.error(await screen.findByRole("img"));
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("closes on a click outside", () => {
    const onClose = vi.fn();
    view(onClose);
    fireEvent.click(screen.getByTestId("viewer-backdrop"));
    expect(onClose).toHaveBeenCalled();
  });
});

describe("the paperclip", () => {
  const props = { onEdit: vi.fn(), onDelete: vi.fn() };

  it.each([
    ["table", ExpenseTable],
    ["cards", ExpenseCards],
  ])("opens the receipt from the %s", async (_name, Rows) => {
    const user = userEvent.setup();
    const onViewReceipt = vi.fn();
    render(<Rows {...props} items={[withReceipt()]} onViewReceipt={onViewReceipt} />);
    await user.click(screen.getByRole("button", { name: "View receipt for Decoration ₹1,20,000" }));
    expect(onViewReceipt).toHaveBeenCalled();
  });

  it("is a dash without a receipt", () => {
    render(<ExpenseTable {...props} items={[expense()]} onViewReceipt={vi.fn()} />);
    expect(screen.queryByRole("button", { name: /View receipt/ })).toBeNull();
  });
});

describe("the dashboard's Total spent card", () => {
  const data = (money: Dashboard["money"]): Dashboard => ({
    wedding: { brideName: "Radha", groomName: "Ravi", weddingDate: "2027-02-14", daysToGo: 68 },
    upcomingEvents: [],
    rsvp: { overall: { invited: 0, attending: 0, declined: 0, notReplied: 0 }, byEvent: [] },
    money,
    tasks: {
      total: 0,
      done: 0,
      pending: 0,
      overdue: 0,
      mine: { total: 0, pending: 0, overdue: 0, next: [] },
    },
    setup: { events: false, tasks: false, guests: false, team: false, invitations: false },
  });

  it("shows the total in rupees, the last expense and a link to Money", () => {
    render(
      <StatCards
        data={data({
          totalSpentPaise: 125_000_000,
          lastExpense: { description: "Flowers", amountPaise: 4_500_000, date: "2026-10-22" },
        })}
      />,
    );
    expect(screen.getByText("₹12,50,000")).toBeInTheDocument();
    expect(document.body).toHaveTextContent("Last added: Flowers · ₹45,000 · 22 Oct");
    expect(screen.getByRole("link", { name: "Open Money" })).toHaveAttribute("href", "/money");
    expect(screen.queryByText("Nothing spent yet")).toBeNull();
  });

  it("shows ₹0 and Nothing spent yet when empty", () => {
    render(<StatCards data={data({ totalSpentPaise: 0, lastExpense: null })} />);
    expect(screen.getByText("₹0")).toBeInTheDocument();
    expect(screen.getByText("Nothing spent yet")).toBeInTheDocument();
  });
});
