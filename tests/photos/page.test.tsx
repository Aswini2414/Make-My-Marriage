// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PhotosView } from "@/components/photos/PhotosView";
import { StorageNotice } from "@/components/photos/StorageNotice";
import type { PhotoItem, QrCodeItem, QrCodeList } from "@/modules/photos/types";

// Component tests for the Photos page. The API is a fake `fetch`: no network, no database.

// The selection limit is 200 in the app; a small one keeps the test short.
vi.mock("@/modules/photos/format", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/photos/format")>()),
  BULK_LIMIT: 3,
}));
const download = vi.hoisted(() => vi.fn(async () => "card.png"));
vi.mock("@/components/photos/card", () => ({ downloadCard: download }));

const id = (n: number) => n.toString(16).padStart(24, "0");
const EV = { haldi: id(9001), sangeet: id(9002) };

const code = (
  label: string,
  eventId: string | null,
  photoCount: number,
  extra = {},
): QrCodeItem => ({
  id: id(eventId ? Number(eventId.slice(-4)) + 1 : 1),
  label,
  eventId,
  uploadsOpen: true,
  uploadUrl: `https://app.test/u/${label.toLowerCase().replace(/\W/g, "")}-token`,
  photoCount,
  ...extra,
});

const qrList = (over: Partial<QrCodeList["storage"]> = {}, items?: QrCodeItem[]): QrCodeList => ({
  items: items ?? [
    code("Whole wedding", null, 4),
    code("Haldi", EV.haldi, 3),
    code("Sangeet", EV.sangeet, 1),
  ],
  storage: { usedBytes: 1000, capBytes: 5 * 1024 ** 3, photoCount: 4, ...over },
});

const photo = (n: number, extra: Partial<PhotoItem> = {}): PhotoItem => ({
  id: id(n),
  eventId: n % 2 ? EV.haldi : null,
  eventName: n % 2 ? "Haldi" : null,
  uploaderName: `Guest ${n}`,
  hidden: false,
  width: 800,
  height: 600,
  createdAt: "2027-02-13T10:48:00.000Z",
  thumbUrl: `https://files.test/${n}/thumb?v=1`,
  fullUrl: `https://files.test/${n}/full?v=1`,
  ...extra,
});

type Handler = (
  url: URL,
  body: Record<string, unknown> | undefined,
) => { status: number; body?: unknown };

const reply = (status: number, body?: unknown) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: new Headers({ "content-type": "application/json" }),
  json: async () => body,
});

let fetchMock: ReturnType<typeof vi.fn>;
let photos: PhotoItem[];
let qr: QrCodeList;
let handlers: Record<string, Handler>;
let version: number;
/** When set, list requests that carry a cursor wait for it. */
let gate: Promise<void> | undefined;

/** A fake server: 24 photos to a page, cursors are positions in `photos`, and the filters work. */
function installApi(over: Record<string, Handler> = {}) {
  handlers = {
    "GET /api/qr-codes": () => ({ status: 200, body: qr }),
    "GET /api/photos": (url) => {
      const ev = url.searchParams.get("eventId");
      const noHidden = url.searchParams.get("hidden") === "false";
      const from = Number(url.searchParams.get("cursor") ?? 0);
      const all = photos
        .filter((p) => (ev === "none" ? !p.eventId : ev ? p.eventId === ev : true))
        .filter((p) => !(noHidden && p.hidden));
      const items = all.slice(from, from + 24).map((p) => ({
        ...p,
        thumbUrl: p.thumbUrl && p.thumbUrl.replace(/v=\d+/, `v=${version}`),
        fullUrl: p.fullUrl && p.fullUrl.replace(/v=\d+/, `v=${version}`),
      }));
      return {
        status: 200,
        body: { items, nextCursor: from + 24 < all.length ? String(from + 24) : null },
      };
    },
    ...over,
  };
  fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(init.body as string) : undefined;
    if (url.searchParams.has("cursor") && gate) await gate;
    const h =
      handlers[`${method} ${url.pathname}`] ??
      handlers[`${method} ${url.pathname.replace(/[0-9a-f]{24}/, ":id")}`];
    if (!h)
      return reply(404, { error: { code: "NOT_FOUND", message: "No such route in the test." } });
    const out = h(url, body);
    return reply(out.status, out.body);
  });
  vi.stubGlobal("fetch", fetchMock);
}

const calls = (method: string, path: string) =>
  fetchMock.mock.calls
    .filter(([u, init]) => String(u).startsWith(path) && (init?.method ?? "GET") === method)
    .map(([u, init]) => ({
      url: new URL(String(u), "http://localhost"),
      body: init?.body ? JSON.parse(init.body as string) : undefined,
    }));

beforeEach(() => {
  version = 1;
  photos = [1, 2, 3, 4].map((n) => photo(n));
  qr = qrList();
  installApi();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  download.mockClear();
  vi.restoreAllMocks();
});

const couple = { bride: "Radha", groom: "Krishna" };
async function open() {
  const user = userEvent.setup();
  render(<PhotosView couple={couple} />);
  await screen.findByRole("list", { name: "QR codes" });
  await waitFor(() => expect(document.querySelectorAll("ul.grid li").length).toBeGreaterThan(0));
  return user;
}
const tiles = () => [...document.querySelectorAll<HTMLElement>("ul.grid li")];
const tile = (n: number) => within(tiles()[n]!).getByRole("button");

describe("the QR codes card", () => {
  it("lists the whole-wedding row and every event row in order, with counts", async () => {
    await open();
    const rows = within(screen.getByRole("list", { name: "QR codes" })).getAllByRole("listitem");
    expect(
      rows.map((r) => within(r).getAllByText(/^(Whole wedding|Haldi|Sangeet)$/)[0]!.textContent),
    ).toEqual(["Whole wedding", "Haldi", "Sangeet"]);
    expect(rows[0]).toHaveTextContent("4 photos");
    expect(rows[1]).toHaveTextContent("3 photos");
    expect(rows[2]).toHaveTextContent("1 photo");
    expect(screen.getByText("3 QR codes")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Photos");
    expect(
      screen.getByText("Guests scan a QR code and upload photos. No login needed."),
    ).toBeInTheDocument();
  });

  it("draws a live QR preview for every row", async () => {
    await open();
    await waitFor(() => expect(screen.getAllByTestId("qr-preview")).toHaveLength(3));
  });

  it("has none of the design-only buttons", async () => {
    await open();
    for (const name of [/export to excel/i, /add expense/i, /download all/i, /manage storage/i]) {
      expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    }
  });

  it("switches uploads off with a PATCH, at once, and keeps it when the server agrees", async () => {
    handlers["PATCH /api/qr-codes/:id"] = (_u, body) => ({
      status: 200,
      body: { qrCode: { ...qr.items[1], ...body } },
    });
    const user = await open();
    const sw = screen.getByRole("switch", { name: "Uploads for Haldi" });
    expect(sw).toBeChecked();
    await user.click(sw);
    expect(sw).not.toBeChecked();
    await waitFor(() => expect(calls("PATCH", "/api/qr-codes")).toHaveLength(1));
    expect(calls("PATCH", "/api/qr-codes")[0]!.body).toEqual({ uploadsOpen: false });
    expect(calls("PATCH", "/api/qr-codes")[0]!.url.pathname).toBe(
      `/api/qr-codes/${qr.items[1]!.id}`,
    );
    expect(screen.getAllByText("Uploads closed").length).toBeGreaterThan(0);
  });

  it("rolls the switch back and says so quietly when the change fails", async () => {
    handlers["PATCH /api/qr-codes/:id"] = () => ({
      status: 500,
      body: { error: { code: "SERVER_ERROR", message: "x" } },
    });
    const user = await open();
    const sw = screen.getByRole("switch", { name: "Uploads for Haldi" });
    await user.click(sw);
    await waitFor(() => expect(sw).toBeChecked());
    expect(
      await screen.findByText("We couldn't change that. Please try again."),
    ).toBeInTheDocument();
  });

  it("copies the full upload address and says Copied for a moment", async () => {
    const user = await open();
    const write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    await user.click(screen.getAllByRole("button", { name: "Copy link for Haldi" })[0]!);
    expect(write).toHaveBeenCalledWith(qr.items[1]!.uploadUrl);
    expect(await screen.findAllByText("Copied")).not.toHaveLength(0);
  });

  it("shows the link, selected, when the browser blocks the clipboard", async () => {
    const user = await open();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("blocked"));
    await user.click(screen.getAllByRole("button", { name: "Copy link for Haldi" })[0]!);
    const field = (await screen.findByDisplayValue(qr.items[1]!.uploadUrl)) as HTMLInputElement;
    expect(field).toHaveAttribute("readonly");
    await waitFor(() =>
      expect(field.selectionEnd! - field.selectionStart!).toBe(field.value.length),
    );
  });

  it("makes the card with the couple, the event and the upload address", async () => {
    const user = await open();
    await user.click(screen.getByRole("button", { name: "Download card: Haldi" }));
    await user.click(await screen.findByRole("menuitem", { name: "Download PNG" }));
    await waitFor(() => expect(download).toHaveBeenCalled());
    expect(download).toHaveBeenLastCalledWith("png", {
      bride: "Radha",
      groom: "Krishna",
      event: "Haldi",
      url: qr.items[1]!.uploadUrl,
    });
    await user.click(screen.getByRole("button", { name: "Download card: Whole wedding" }));
    await user.click(await screen.findByRole("menuitem", { name: "Download PDF (A5)" }));
    await waitFor(() => expect(download).toHaveBeenCalledTimes(2));
    expect(download).toHaveBeenLastCalledWith("pdf", {
      bride: "Radha",
      groom: "Krishna",
      event: null,
      url: qr.items[0]!.uploadUrl,
    });
  });

  it("tells you when the card could not be made", async () => {
    download.mockRejectedValueOnce(new Error("fonts"));
    const user = await open();
    await user.click(screen.getByRole("button", { name: "Download card: Haldi" }));
    await user.click(await screen.findByRole("menuitem", { name: "Download PNG" }));
    expect(
      await screen.findByText("We couldn't prepare the card. Please try again."),
    ).toBeInTheDocument();
  });

  it("has compact phone rows: name and count, switch, Copy and a menu", async () => {
    await open();
    const row = within(screen.getByRole("list", { name: "QR codes" })).getAllByRole("listitem")[1]!;
    expect(within(row).getByRole("switch")).toBeInTheDocument();
    expect(
      within(row).getByRole("button", { name: "More actions for Haldi" }).closest(".sm\\:hidden"),
    ).toHaveClass("sm:hidden");
    expect(
      within(row).getByRole("button", { name: "Download card: Haldi" }).closest(".hidden"),
    ).toHaveClass("sm:flex");
  });
});

describe("the storage notice", () => {
  const cap = 5 * 1024 ** 3;
  const text = (used: number) => {
    const { container } = render(
      <StorageNotice storage={{ usedBytes: used, capBytes: cap, photoCount: 0 }} />,
    );
    const out = container.textContent;
    cleanup();
    return out;
  };

  it("is silent at 79%, appears at 80% and says full at 100%", () => {
    expect(text(Math.floor(cap * 0.79))).toBe("");
    expect(text(cap * 0.8)).toBe("Storage nearly full: 4 GB of 5 GB used.");
    expect(text(Math.floor(cap * 0.92))).toBe("Storage nearly full: 4.6 GB of 5 GB used.");
    expect(text(cap)).toBe("Storage is full. New uploads are paused.");
    expect(text(cap + 5)).toBe("Storage is full. New uploads are paused.");
  });

  it("uses MB under a gigabyte and has no button", () => {
    const { container } = render(
      <StorageNotice
        storage={{ usedBytes: 850 * 1024 ** 2, capBytes: 1024 ** 3, photoCount: 0 }}
      />,
    );
    expect(container.textContent).toBe("Storage nearly full: 850 MB of 1 GB used.");
    expect(container.querySelector("button, a")).toBeNull();
  });

  it("shows on the page from the API numbers", async () => {
    qr = qrList({ usedBytes: Math.floor(cap * 0.85), capBytes: cap });
    await open();
    expect(screen.getByText(/Storage nearly full/)).toBeInTheDocument();
  });
});

describe("the toolbar and the grid", () => {
  it("has chips for All and each event, and Whole wedding only when photos have no event", async () => {
    qr = qrList({ photoCount: 6 });
    await open();
    const group = screen.getByRole("group", { name: "Show photos from" });
    expect(
      within(group)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["All", "Haldi", "Sangeet", "Whole wedding"]);
    cleanup();
    qr = qrList({ photoCount: 4 }, [code("Whole wedding", null, 4), code("Haldi", EV.haldi, 4)]);
    await open();
    expect(
      within(screen.getByRole("group", { name: "Show photos from" }))
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["All", "Haldi"]);
  });

  it("asks for one event, or for photos with no event", async () => {
    qr = qrList({ photoCount: 6 });
    const user = await open();
    await user.click(screen.getByRole("button", { name: "Haldi" }));
    await waitFor(() =>
      expect(calls("GET", "/api/photos").at(-1)!.url.searchParams.get("eventId")).toBe(EV.haldi),
    );
    await waitFor(() => expect(tiles()).toHaveLength(2));
    await user.click(screen.getByRole("button", { name: "Whole wedding" }));
    await waitFor(() =>
      expect(calls("GET", "/api/photos").at(-1)!.url.searchParams.get("eventId")).toBe("none"),
    );
  });

  it("shows hidden photos with a ribbon, and asks without them when Show hidden is off", async () => {
    photos[1] = photo(2, { hidden: true });
    const user = await open();
    expect(calls("GET", "/api/photos")[0]!.url.searchParams.has("hidden")).toBe(false);
    expect(screen.getByText("Hidden")).toBeInTheDocument();
    await user.click(screen.getByRole("switch", { name: "Show hidden" }));
    await waitFor(() =>
      expect(calls("GET", "/api/photos").at(-1)!.url.searchParams.get("hidden")).toBe("false"),
    );
    await waitFor(() => expect(tiles()).toHaveLength(3));
    expect(screen.queryByText("Hidden")).not.toBeInTheDocument();
  });

  it("loads more with a cursor and keeps the selection", async () => {
    photos = Array.from({ length: 30 }, (_, i) => photo(i + 1));
    qr = qrList({ photoCount: 30 });
    const user = await open();
    expect(tiles()).toHaveLength(24);
    await user.click(screen.getByRole("button", { name: "Select" }));
    await user.click(tile(0));
    await user.click(tile(1));
    expect(screen.getByRole("toolbar")).toHaveTextContent("2 selected");
    await user.click(screen.getByRole("button", { name: "Load more" }));
    await waitFor(() => expect(tiles()).toHaveLength(30));
    expect(calls("GET", "/api/photos").at(-1)!.url.searchParams.get("cursor")).toBe("24");
    expect(screen.getByRole("toolbar")).toHaveTextContent("2 selected");
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
  });

  it("ignores a Load more answer that arrives after the filter changed", async () => {
    photos = Array.from({ length: 30 }, (_, i) => photo(i + 1));
    qr = qrList({ photoCount: 30 });
    let release!: () => void;
    gate = new Promise<void>((r) => (release = r));
    const user = await open();
    await user.click(screen.getByRole("button", { name: "Load more" }));
    await user.click(screen.getByRole("button", { name: "Haldi" }));
    await waitFor(() => expect(tiles()).toHaveLength(15));
    release();
    gate = undefined;
    await new Promise((r) => setTimeout(r, 50));
    // Expired links: the refresh must ask for Haldi from the start, never with the old cursor.
    version = 2;
    fireEvent.error(document.querySelector("ul.grid img")!);
    await waitFor(() =>
      expect(document.querySelector("ul.grid img")!.getAttribute("src")).toContain("v=2"),
    );
    const asked = calls("GET", "/api/photos").filter(
      (c) => c.url.searchParams.get("eventId") === EV.haldi,
    );
    expect(asked.every((c) => !c.url.searchParams.has("cursor"))).toBe(true);
  });

  it("uses 2, 3 and 5 columns, scrolls the chips sideways and lazy-loads the thumbnails", async () => {
    await open();
    expect(document.querySelector("ul.grid")).toHaveClass(
      "grid-cols-2",
      "sm:grid-cols-3",
      "lg:grid-cols-5",
    );
    expect(screen.getByRole("group", { name: "Show photos from" })).toHaveClass("overflow-x-auto");
    for (const img of document.querySelectorAll("ul.grid img"))
      expect(img).toHaveAttribute("loading", "lazy");
  });

  it("shows the uploader name only as text", async () => {
    photos[0] = photo(1, { uploaderName: '<img src=x onerror="alert(1)"> Asha' });
    const user = await open();
    expect(document.querySelector('img[src="x"]')).toBeNull();
    await user.click(tile(0));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText('<img src=x onerror="alert(1)"> Asha')).toBeInTheDocument();
    expect(dialog.querySelector('img[src="x"]')).toBeNull();
  });
});

describe("selecting and changing photos", () => {
  async function selectTwo() {
    const user = await open();
    await user.click(screen.getByRole("button", { name: "Select" }));
    await user.click(tile(0));
    await user.click(tile(1));
    return user;
  }

  it("refuses more than the limit with a calm message", async () => {
    const user = await open();
    await user.click(screen.getByRole("button", { name: "Select" }));
    for (let i = 0; i < 4; i++) await user.click(tile(i));
    expect(screen.getByRole("toolbar")).toHaveTextContent("3 selected");
    expect(screen.getByText("You can select up to 3 photos at a time.")).toBeInTheDocument();
  });

  it("hides the selected photos in one bulk call", async () => {
    handlers["POST /api/photos/bulk"] = (_u, body) => ({
      status: 200,
      body: { updated: (body!.ids as string[]).length },
    });
    const user = await selectTwo();
    await user.click(screen.getByRole("button", { name: "Hide" }));
    await waitFor(() => expect(screen.getAllByText("Hidden")).toHaveLength(2));
    expect(calls("POST", "/api/photos/bulk")[0]!.body).toEqual({
      action: "hide",
      ids: [id(1), id(2)],
    });
    expect(await screen.findByText("2 photos hidden")).toBeInTheDocument();
    expect(screen.queryByRole("toolbar")).not.toBeInTheDocument();
  });

  it("offers Show when every selected photo is hidden", async () => {
    photos[0] = photo(1, { hidden: true });
    photos[1] = photo(2, { hidden: true });
    handlers["POST /api/photos/bulk"] = (_u, body) => ({
      status: 200,
      body: { updated: (body!.ids as string[]).length },
    });
    const user = await selectTwo();
    await user.click(screen.getByRole("button", { name: "Show" }));
    await waitFor(() =>
      expect(calls("POST", "/api/photos/bulk")[0]!.body).toEqual({
        action: "show",
        ids: [id(1), id(2)],
      }),
    );
    await waitFor(() => expect(screen.queryByText("Hidden")).not.toBeInTheDocument());
  });

  it("deletes after a question, then updates the counts without a reload", async () => {
    handlers["POST /api/photos/bulk"] = (_u, body) => ({
      status: 200,
      body: { updated: (body!.ids as string[]).length },
    });
    const user = await selectTwo();
    const before = calls("GET", "/api/qr-codes").length;
    await user.click(within(screen.getByRole("toolbar")).getByRole("button", { name: "Delete" }));
    const modal = await screen.findByRole("dialog");
    expect(within(modal).getByRole("heading")).toHaveTextContent("Delete 2 photos?");
    await user.click(within(modal).getByRole("button", { name: "Keep photos" }));
    expect(calls("POST", "/api/photos/bulk")).toHaveLength(0);
    await user.click(within(screen.getByRole("toolbar")).getByRole("button", { name: "Delete" }));
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete photos" }),
    );
    await waitFor(() => expect(tiles()).toHaveLength(2));
    expect(calls("POST", "/api/photos/bulk")[0]!.body).toEqual({
      action: "delete",
      ids: [id(1), id(2)],
    });
    await waitFor(() => expect(calls("GET", "/api/qr-codes").length).toBe(before + 1));
    expect(calls("GET", "/api/photos").length).toBe(1);
  });

  it("keeps the selection and says nothing changed when the call fails", async () => {
    handlers["POST /api/photos/bulk"] = () => ({
      status: 500,
      body: { error: { code: "SERVER_ERROR", message: "x" } },
    });
    const user = await selectTwo();
    await user.click(screen.getByRole("button", { name: "Hide" }));
    expect(
      await screen.findByText(/We couldn't hide 2 photos. Nothing was changed/),
    ).toBeInTheDocument();
    expect(screen.getByRole("toolbar")).toHaveTextContent("2 selected");
    expect(screen.queryByText("Hidden")).not.toBeInTheDocument();
  });

  it("says how many failed if the server changed fewer than asked", async () => {
    handlers["POST /api/photos/bulk"] = () => ({ status: 200, body: { updated: 1 } });
    const user = await selectTwo();
    await user.click(screen.getByRole("button", { name: "Hide" }));
    expect(
      await screen.findByText("1 of 2 photos couldn't be changed. They are still selected."),
    ).toBeInTheDocument();
    expect(screen.getByRole("toolbar")).toHaveTextContent("2 selected");
  });

  it("refreshes the list when a photo was already removed elsewhere", async () => {
    handlers["POST /api/photos/bulk"] = () => ({
      status: 404,
      body: { error: { code: "NOT_FOUND", message: "gone" } },
    });
    const user = await selectTwo();
    await user.click(screen.getByRole("button", { name: "Hide" }));
    expect(
      await screen.findByText(
        "Some of those photos were already gone. The list has been refreshed.",
      ),
    ).toBeInTheDocument();
    await waitFor(() => expect(calls("GET", "/api/photos").length).toBe(2));
  });

  it("puts the selection bar at the bottom, full width on phones", async () => {
    await selectTwo();
    expect(screen.getByRole("toolbar").parentElement).toHaveClass(
      "fixed",
      "bottom-[max(1rem,env(safe-area-inset-bottom))]",
      "inset-x-4",
    );
  });
});

describe("the photo drawer", () => {
  it("opens with the details, plain text, in India time", async () => {
    const user = await open();
    await user.click(tile(0));
    const d = await screen.findByRole("dialog", { name: "Photo details" });
    expect(d).toHaveTextContent("Haldi");
    expect(d).toHaveTextContent("Guest 1");
    expect(d).toHaveTextContent("13 Feb 2027, 4:18 PM");
    expect(d).toHaveTextContent("1 of 4");
    expect(within(d).getByRole("button", { name: "Hide" })).toBeInTheDocument();
  });

  it('says "Guest" and "Whole wedding" when there is no name or event', async () => {
    photos[1] = photo(2, { uploaderName: null });
    const user = await open();
    await user.click(tile(1));
    const d = await screen.findByRole("dialog");
    expect(d).toHaveTextContent("Whole wedding");
    expect(d).toHaveTextContent("Uploaded byGuest");
  });

  it("moves with the arrow keys and the buttons, and stops at the ends", async () => {
    const user = await open();
    await user.click(tile(0));
    const d = await screen.findByRole("dialog");
    expect(within(d).getByRole("button", { name: "Previous photo" })).toBeDisabled();
    await user.keyboard("{ArrowRight}");
    expect(d).toHaveTextContent("2 of 4");
    await user.click(within(d).getByRole("button", { name: "Next photo" }));
    expect(d).toHaveTextContent("3 of 4");
    await user.keyboard("{ArrowLeft}");
    expect(d).toHaveTextContent("2 of 4");
    await user.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
    expect(d).toHaveTextContent("4 of 4");
    expect(within(d).getByRole("button", { name: "Next photo" })).toBeDisabled();
  });

  it("traps focus, closes on Escape and gives focus back to the photo", async () => {
    // jsdom has no layout; the trap skips controls without boxes.
    vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([
      {},
    ] as unknown as DOMRectList);
    const user = await open();
    await user.click(tile(2));
    const d = await screen.findByRole("dialog");
    expect(d.contains(document.activeElement)).toBe(true);
    for (let i = 0; i < 12; i++) {
      await user.tab();
      expect(d.contains(document.activeElement)).toBe(true);
    }
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(document.activeElement).toBe(tile(2));
  });

  it("hides a photo from the drawer", async () => {
    handlers["PATCH /api/photos/:id"] = (_u, body) => ({
      status: 200,
      body: { photo: { ...photos[0], ...body } },
    });
    const user = await open();
    await user.click(tile(0));
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Hide" }),
    );
    await waitFor(() => expect(screen.getAllByText("Hidden").length).toBeGreaterThan(0));
    expect(calls("PATCH", "/api/photos")[0]!.body).toEqual({ hidden: true });
    expect(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Show" }),
    ).toBeInTheDocument();
  });

  it("deletes one photo after a question and moves on to the next", async () => {
    handlers["DELETE /api/photos/:id"] = () => ({ status: 204 });
    const user = await open();
    await user.click(tile(0));
    await user.click(
      within(await screen.findByRole("dialog", { name: "Photo details" })).getByRole("button", {
        name: "Delete",
      }),
    );
    const modal = await screen.findByRole("dialog", { name: "Delete this photo?" });
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("dialog", { name: "Photo details" })).toHaveTextContent("1 of 4");
    await user.click(within(modal).getByRole("button", { name: "Delete photo" }));
    await waitFor(() => expect(tiles()).toHaveLength(3));
    expect(calls("DELETE", "/api/photos")[0]!.url.pathname).toBe(`/api/photos/${id(1)}`);
    expect(screen.getByRole("dialog", { name: "Photo details" })).toHaveTextContent("Guest 2");
  });

  it("asks for the download link and follows it", async () => {
    handlers["GET /api/photos/:id/download"] = () => ({
      status: 200,
      body: { url: "https://files.test/dl?x=1", fileName: "haldi-00000001-guest-1.jpg" },
    });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push([this.href, this.download]);
    });
    const clicked: [string, string][] = [];
    const user = await open();
    await user.click(tile(0));
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Download" }),
    );
    await waitFor(() =>
      expect(clicked).toEqual([["https://files.test/dl?x=1", "haldi-00000001-guest-1.jpg"]]),
    );
    click.mockRestore();
  });
});

describe("the page states", () => {
  it("shows the empty card, with the QR codes above and no toolbar", async () => {
    photos = [];
    qr = qrList({ photoCount: 0 }, [code("Whole wedding", null, 0)]);
    render(<PhotosView couple={couple} />);
    expect(
      await screen.findByText(
        "No photos yet. Share a QR code at your events so guests can start uploading.",
      ),
    ).toBeInTheDocument();
    expect(await screen.findByRole("list", { name: "QR codes" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Show photos from" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Select" })).not.toBeInTheDocument();
  });

  it("shows skeletons first", () => {
    fetchMock.mockImplementation(() => new Promise(() => {}));
    render(<PhotosView couple={couple} />);
    expect(screen.getByRole("status", { name: "Loading QR codes" })).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Loading photos" })).toBeInTheDocument();
  });

  it("retries a failed load", async () => {
    let fail = true;
    handlers["GET /api/qr-codes"] = () =>
      fail
        ? { status: 500, body: { error: { code: "SERVER_ERROR", message: "Down for now." } } }
        : { status: 200, body: qr };
    const user = userEvent.setup();
    render(<PhotosView couple={couple} />);
    expect(await screen.findByText("We couldn't load your QR codes")).toBeInTheDocument();
    fail = false;
    await user.click(screen.getAllByRole("button", { name: "Try again" })[0]!);
    expect(await screen.findByRole("list", { name: "QR codes" })).toBeInTheDocument();
  });

  it("asks for fresh links once when a picture fails, and never in a loop", async () => {
    await open();
    const img = () => document.querySelector<HTMLImageElement>("ul.grid img")!;
    expect(img().src).toContain("v=1");
    version = 2;
    fireEvent.error(img());
    await waitFor(() => expect(img().src).toContain("v=2"));
    const asked = calls("GET", "/api/photos").length;
    expect(asked).toBe(2);
    // The new link fails as well: a calm placeholder, and no further request.
    fireEvent.error(img());
    fireEvent.error(document.querySelector("ul.grid img") ?? img());
    await new Promise((r) => setTimeout(r, 50));
    expect(calls("GET", "/api/photos").length).toBe(asked);
  });
});

describe("the same page for Admin and Manager", () => {
  it("is given the same data for both roles", async () => {
    const role = { current: "admin" as "admin" | "manager" };
    vi.resetModules();
    vi.doMock("@/lib/page-access", () => ({
      pageMember: async () => ({
        user: { id: "u" },
        member: { role: role.current, wedding: { brideName: "Radha", groomName: "Krishna" } },
      }),
    }));
    const { default: Page } = await import("@/app/(dashboard)/photos/page");
    const admin = await Page();
    role.current = "manager";
    const manager = await Page();
    expect(manager.props).toEqual(admin.props);
    expect(admin.props.couple).toEqual({ bride: "Radha", groom: "Krishna" });
    vi.doUnmock("@/lib/page-access");
  });
});
