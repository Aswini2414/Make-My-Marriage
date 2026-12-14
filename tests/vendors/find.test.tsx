// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FindVendorsView } from "@/components/vendors/find/FindVendorsView";
import { ADD_LIMIT_MESSAGE, SharedVendorCard } from "@/components/vendors/find/SharedVendorCard";
import {
  directoryPath,
  directoryFiltersFrom,
  directoryScope,
  linkKind,
  safeHttps,
  telHref,
} from "@/modules/vendors/format";
import { mapsSearchUrl } from "@/modules/vendors/schema";
import type { SharedVendorItem, SharedVendorList } from "@/modules/vendors/types";

// Find vendors. The API is a fake `fetch`: no network, no database.

/** The address bar the page starts with; a test sets it before rendering. */
let address = new URLSearchParams();
vi.mock("next/navigation", () => ({
  useSearchParams: () => address,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

const ID = "s".repeat(24);
const entry = (extra: Partial<SharedVendorItem> = {}): SharedVendorItem => ({
  id: ID,
  name: "Katha Studios",
  category: "photography",
  city: "Vijayawada",
  phone: "+91 98480 12345",
  websiteLink: "https://kathastudios.in",
  useCount: 3,
  inMyList: false,
  ...extra,
});

type Call = { method: string; url: string };
let calls: Call[];
/** Answers GET /api/shared-vendors for the parsed query. */
let directory: (q: URLSearchParams) => Response | Promise<Response>;
let answers: Record<string, () => Response | Promise<Response>>;

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
const failure = (status: number, code: string, message: string) =>
  json({ error: { code, message } }, status);
const list = (items: SharedVendorItem[], nextCursor?: string): SharedVendorList => ({
  items,
  ...(nextCursor ? { nextCursor } : {}),
});

beforeEach(() => {
  address = new URLSearchParams();
  window.history.replaceState(null, "", "/vendors/find");
  calls = [];
  directory = () => json(list([entry()]));
  answers = {};
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET";
    calls.push({ method, url });
    if (method === "GET" && url.startsWith("/api/shared-vendors?")) {
      return directory(new URLSearchParams(url.split("?")[1]));
    }
    const answer = answers[`${method} ${url}`];
    if (!answer) throw new Error(`unexpected ${method} ${url}`);
    return answer();
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const view = (props: Partial<Parameters<typeof FindVendorsView>[0]> = {}) =>
  render(
    <FindVendorsView
      defaultCity=""
      directoryCities={["Hyderabad", "Vijayawada"]}
      events={[]}
      {...props}
    />,
  );
const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const browses = () =>
  calls
    .filter((c) => c.method === "GET" && c.url.startsWith("/api/shared-vendors?"))
    .map((c) => new URLSearchParams(c.url.split("?")[1]));
const card = async (name = "Katha Studios") =>
  (await screen.findByRole("heading", { name })).closest("article") as HTMLElement;

describe("format helpers", () => {
  it("lets only https links through", () => {
    expect(safeHttps("https://kathastudios.in")).toBe("https://kathastudios.in");
    expect(safeHttps("http://kathastudios.in")).toBeUndefined();
    expect(safeHttps("javascript:alert(1)")).toBeUndefined();
    expect(safeHttps("not a url")).toBeUndefined();
    expect(safeHttps(undefined)).toBeUndefined();
  });

  it("keeps only digits and a leading plus in tel links", () => {
    expect(telHref("+91 98480-12345")).toBe("tel:+919848012345");
    expect(telHref("98480 (123) 45+")).toBe("tel:9848012345");
    expect(telHref("call me")).toBeUndefined();
  });

  it("picks the icon by host", () => {
    expect(linkKind("https://instagram.com/katha")).toBe("instagram");
    expect(linkKind("https://www.instagram.com/katha")).toBe("instagram");
    expect(linkKind("https://instagram.com.evil.test/katha")).toBe("website");
    expect(linkKind("https://kathastudios.in")).toBe("website");
  });

  it("builds the browse request and the empty-state wording", () => {
    expect(directoryPath({ category: "", city: " ", q: "" })).toBe("/api/shared-vendors?limit=12");
    expect(directoryPath({ category: "photography", city: "Vijayawada", q: "k" }, "c1")).toBe(
      "/api/shared-vendors?category=photography&city=Vijayawada&q=k&limit=12&cursor=c1",
    );
    expect(directoryScope({ category: "photography", city: "Vijayawada", q: "" })).toBe(
      "for Photography in Vijayawada",
    );
    expect(directoryScope({ category: "", city: "Vijayawada", q: "" })).toBe("in Vijayawada");
  });

  it("builds the Maps search with no trailing space when there is no city", () => {
    expect(mapsSearchUrl("photography", "")).toBe(
      "https://www.google.com/maps/search/?api=1&query=photography",
    );
  });
});

describe("Search for a vendor", () => {
  it("keeps the Maps button disabled until a category is chosen", async () => {
    const user = userEvent.setup();
    view();
    const disabled = screen.getByRole("button", { name: "Search on Google Maps" });
    expect(disabled).toBeDisabled();
    expect(screen.queryByRole("link", { name: /Search on Google Maps/ })).toBeNull();

    await user.selectOptions(byId("maps-category"), "decoration");
    const link = screen.getByRole("link", { name: "Search on Google Maps (opens in a new tab)" });
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(
      screen.getByText(
        "Opens Google Maps in a new tab. Copy the vendor’s Maps link back here when you add them.",
      ),
    ).toBeInTheDocument();
  });

  it("builds the link through the shared helper, encoded", async () => {
    const user = userEvent.setup();
    view();
    await user.selectOptions(byId("maps-category"), "decoration");
    await user.type(byId("maps-city"), "Hyd & Sec");
    const link = screen.getByRole("link", { name: /Search on Google Maps/ });
    expect(link).toHaveAttribute("href", mapsSearchUrl("decoration", "Hyd & Sec"));
    expect(link.getAttribute("href")).toContain("query=");
    expect(link.getAttribute("href")).toContain("%26");
    expect(link.getAttribute("href")).not.toContain(" ");
  });

  it("prefills the city and browses it", async () => {
    view({ defaultCity: "Vijayawada" });
    expect(byId<HTMLInputElement>("maps-city").value).toBe("Vijayawada");
    expect(byId<HTMLInputElement>("dir-city").value).toBe("Vijayawada");
    await card();
    expect(browses()[0]!.get("city")).toBe("Vijayawada");
  });

  it("makes the directory follow the search card, while its own filters stay separate", async () => {
    const user = userEvent.setup();
    view();
    await card();
    await user.selectOptions(byId("maps-category"), "photography");
    expect(byId<HTMLSelectElement>("dir-category").value).toBe("photography");
    await user.type(byId("maps-city"), "Guntur");
    expect(byId<HTMLInputElement>("dir-city").value).toBe("Guntur");
    await waitFor(() => {
      const last = browses().at(-1)!;
      expect(last.get("category")).toBe("photography");
      expect(last.get("city")).toBe("Guntur");
    });

    // Changing the directory filter on its own leaves the search card alone.
    await user.selectOptions(byId("dir-category"), "catering");
    expect(byId<HTMLSelectElement>("maps-category").value).toBe("photography");
    await user.type(screen.getByRole("searchbox", { name: "Search shared vendors by name" }), "ka");
    await waitFor(() => {
      const last = browses().at(-1)!;
      expect(last.get("category")).toBe("catering");
      expect(last.get("q")).toBe("ka");
    });
  });
});

describe("a shared vendor card", () => {
  it("shows the entry as text, with links only when present", async () => {
    view();
    const c = await card();
    expect(within(c).getByText("Photography")).toBeInTheDocument();
    expect(within(c).getByText("Vijayawada")).toBeInTheDocument();
    expect(
      within(c).getByRole("link", { name: "Call Katha Studios, +91 98480 12345" }),
    ).toHaveAttribute("href", "tel:+919848012345");
    const site = within(c).getByRole("link", {
      name: "Katha Studios website (opens in a new tab)",
    });
    expect(site).toHaveAttribute("href", "https://kathastudios.in");
    expect(site).toHaveAttribute("target", "_blank");
    expect(site).toHaveAttribute("rel", "noopener noreferrer");
    expect(within(c).queryByRole("link", { name: /Instagram/ })).toBeNull();
    expect(within(c).getByText("Shared by a couple on Make My Marriage")).toBeInTheDocument();
    expect(
      within(c).getByRole("button", { name: "Add Katha Studios to my vendors" }),
    ).toBeEnabled();
    expect(within(c).getByRole("button", { name: "Report Katha Studios" })).toBeInTheDocument();
  });

  it("uses the camera for Instagram and leaves out missing or non-https links", async () => {
    directory = () =>
      json(
        list([
          entry({ websiteLink: "https://www.instagram.com/katha" }),
          entry({ id: "t".repeat(24), name: "No Links", phone: undefined, websiteLink: undefined }),
          entry({ id: "u".repeat(24), name: "Bad Link", websiteLink: "javascript:alert(1)" }),
          entry({ id: "v".repeat(24), name: "Plain Http", websiteLink: "http://plain.test" }),
        ]),
      );
    view();
    const insta = await card();
    expect(
      within(insta).getByRole("link", { name: "Katha Studios on Instagram (opens in a new tab)" }),
    ).toHaveAttribute("href", "https://www.instagram.com/katha");
    for (const name of ["No Links", "Bad Link", "Plain Http"]) {
      const c = await card(name);
      expect(within(c).queryByRole("link", { name: /opens in a new tab/ })).toBeNull();
    }
    expect(within(await card("No Links")).queryByRole("link", { name: /^Call/ })).toBeNull();
    expect(document.querySelector('a[href^="javascript:"]')).toBeNull();
    expect(document.querySelector('a[href^="http:"]')).toBeNull();
  });

  it("never shows wedding or user data, even if a response carried some", async () => {
    directory = () =>
      json(
        list([
          {
            ...entry(),
            weddingId: "w".repeat(24),
            createdBy: "Radha",
            sharedByWeddingId: "x".repeat(24),
          } as SharedVendorItem,
        ]),
      );
    view();
    const c = await card();
    expect(c.textContent).not.toMatch(/Radha|wwww|xxxx/);
  });

  it("adds to my vendors and links to the new vendor", async () => {
    const user = userEvent.setup();
    answers[`POST /api/shared-vendors/${ID}/add`] = () =>
      json({ vendor: { id: "n".repeat(24) } }, 201);
    view();
    const c = await card();
    await user.click(within(c).getByRole("button", { name: "Add Katha Studios to my vendors" }));
    expect(await within(c).findByText("Added to your vendors")).toBeInTheDocument();
    expect(within(c).getByText("Shortlisted")).toBeInTheDocument();
    expect(within(c).getByRole("button", { name: "In your vendors" })).toBeDisabled();
    expect(within(c).getByRole("link", { name: "Open vendor Katha Studios" })).toHaveAttribute(
      "href",
      `/vendors/${"n".repeat(24)}`,
    );
  });

  it("shows the same state when the API says it is already added", async () => {
    const user = userEvent.setup();
    answers[`POST /api/shared-vendors/${ID}/add`] = () =>
      failure(409, "VENDOR_ALREADY_ADDED", "This vendor is already in your list.");
    view();
    const c = await card();
    await user.click(within(c).getByRole("button", { name: "Add Katha Studios to my vendors" }));
    expect(await within(c).findByText("Added to your vendors")).toBeInTheDocument();
    expect(within(c).getByRole("button", { name: "In your vendors" })).toBeDisabled();
    expect(within(c).queryByRole("alert")).toBeNull();
  });

  it("asks to wait a minute when rate limited", async () => {
    const user = userEvent.setup();
    answers[`POST /api/shared-vendors/${ID}/add`] = () =>
      failure(429, "RATE_LIMITED", "Too many attempts. Try again later.");
    view();
    const c = await card();
    await user.click(within(c).getByRole("button", { name: "Add Katha Studios to my vendors" }));
    expect(await within(c).findByRole("alert")).toHaveTextContent(ADD_LIMIT_MESSAGE);
    expect(
      within(c).getByRole("button", { name: "Add Katha Studios to my vendors" }),
    ).toBeEnabled();
  });

  it("shows other errors from the API under the button", async () => {
    const user = userEvent.setup();
    answers[`POST /api/shared-vendors/${ID}/add`] = () =>
      failure(404, "NOT_FOUND", "That listing is no longer available.");
    view();
    const c = await card();
    await user.click(within(c).getByRole("button", { name: "Add Katha Studios to my vendors" }));
    expect(await within(c).findByRole("alert")).toHaveTextContent(
      "That listing is no longer available.",
    );
    expect(within(c).queryByText("Added to your vendors")).toBeNull();
  });

  it("loads in the In your vendors state for entries already copied", async () => {
    directory = () => json(list([entry({ inMyList: true, myVendorId: "m".repeat(24) })]));
    view();
    const c = await card();
    expect(within(c).getByText("In your vendors", { selector: "p" })).toBeInTheDocument();
    expect(within(c).getByRole("button", { name: "In your vendors" })).toBeDisabled();
    expect(within(c).queryByRole("button", { name: /to my vendors/ })).toBeNull();
    expect(within(c).getByRole("link", { name: "Open vendor Katha Studios" })).toHaveAttribute(
      "href",
      `/vendors/${"m".repeat(24)}`,
    );
  });
});

describe("reporting a listing", () => {
  it("asks first, can be cancelled or closed with Escape, then reports", async () => {
    const user = userEvent.setup();
    answers[`POST /api/shared-vendors/${ID}/report`] = () => new Response(null, { status: 204 });
    view();
    const c = await card();

    await user.click(within(c).getByRole("button", { name: "Report Katha Studios" }));
    let dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading")).toHaveTextContent("Report this listing?");
    expect(
      within(dialog).getByText("Tell us if it is wrong, spam or not a real business."),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    await user.click(within(c).getByRole("button", { name: "Report Katha Studios" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(calls.filter((x) => x.method === "POST")).toHaveLength(0);

    await user.click(within(c).getByRole("button", { name: "Report Katha Studios" }));
    dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Report" }));
    expect(await within(c).findByText("Reported. Thank you.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(within(c).queryByRole("button", { name: "Report Katha Studios" })).toBeNull();
  });

  it("shows errors in the dialog", async () => {
    const user = userEvent.setup();
    answers[`POST /api/shared-vendors/${ID}/report`] = () =>
      failure(500, "SERVER_ERROR", "Something went wrong. Please try again.");
    view();
    const c = await card();
    await user.click(within(c).getByRole("button", { name: "Report Katha Studios" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Report" }));
    expect(await within(screen.getByRole("dialog")).findByRole("alert")).toHaveTextContent(
      "Something went wrong. Please try again.",
    );
    expect(within(c).queryByText("Reported. Thank you.")).toBeNull();
  });
});

describe("directory states", () => {
  it("names the filters when nothing matches, with a Maps link", async () => {
    directory = () => json(list([]));
    const user = userEvent.setup();
    view({ defaultCity: "Vijayawada" });
    await user.selectOptions(byId("maps-category"), "photography");
    const heading = await screen.findByRole("heading", {
      name: "No shared vendors for Photography in Vijayawada yet",
    });
    expect(within(heading).getByText("yet").tagName).toBe("EM");
    expect(
      screen.getByText("Be the first: add a vendor and tick Share with other couples."),
    ).toBeInTheDocument();
    const maps = screen.getByRole("link", {
      name: "Search on Google Maps instead (opens in a new tab)",
    });
    expect(maps).toHaveAttribute("href", mapsSearchUrl("photography", "Vijayawada"));
    expect(maps).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("says plainly when the directory is empty", async () => {
    directory = () => json(list([]));
    view({ directoryCities: [] });
    expect(
      await screen.findByRole("heading", { name: "No shared vendors yet" }),
    ).toBeInTheDocument();
  });

  it("shows skeletons while loading, then an error with retry", async () => {
    let fail = true;
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    directory = async () => {
      await gate;
      return fail
        ? failure(500, "SERVER_ERROR", "Something went wrong. Please try again.")
        : json(list([entry()]));
    };
    const user = userEvent.setup();
    view();
    expect(screen.getByRole("status", { name: "Loading shared vendors" })).toBeInTheDocument();
    release();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Something went wrong. Please try again.");
    fail = false;
    await user.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await card()).toBeInTheDocument();
  });

  it("loads 12 more with Load more, and hides the button at the end", async () => {
    const page1 = Array.from({ length: 12 }, (_, i) =>
      entry({ id: i.toString(16).padStart(24, "0"), name: `Vendor ${i + 1}` }),
    );
    directory = (q) =>
      q.get("cursor") === "next"
        ? json(list([entry({ id: "f".repeat(24), name: "Vendor 13" })]))
        : json(list(page1, "next"));
    const user = userEvent.setup();
    view();
    await card("Vendor 12");
    expect(browses()[0]!.get("limit")).toBe("12");
    expect(screen.getAllByRole("article")).toHaveLength(12);
    await user.click(screen.getByRole("button", { name: "Load more" }));
    await card("Vendor 13");
    expect(screen.getAllByRole("article")).toHaveLength(13);
    expect(browses().at(-1)!.get("cursor")).toBe("next");
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
  });
});

describe("the page header", () => {
  it("keeps Find vendors selected and opens the add panel", async () => {
    view();
    await card();
    expect(screen.getByRole("link", { name: "Find vendors" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    fireEvent.click(screen.getByRole("button", { name: "Add vendor" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });
});

describe("after a manual test", () => {
  it("moves focus to Open vendor once added, so it is not lost with the pressed button", async () => {
    const user = userEvent.setup();
    answers[`POST /api/shared-vendors/${ID}/add`] = () =>
      json({ vendor: { id: "n".repeat(24) } }, 201);
    view();
    const c = await card();
    await user.click(within(c).getByRole("button", { name: "Add Katha Studios to my vendors" }));
    await waitFor(() =>
      expect(within(c).getByRole("link", { name: "Open vendor Katha Studios" })).toHaveFocus(),
    );
  });

  it("moves focus to the thank-you line after reporting", async () => {
    const user = userEvent.setup();
    answers[`POST /api/shared-vendors/${ID}/report`] = () => new Response(null, { status: 204 });
    view();
    const c = await card();
    await user.click(within(c).getByRole("button", { name: "Report Katha Studios" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Report" }));
    await waitFor(() => expect(within(c).getByText("Reported. Thank you.")).toHaveFocus());
  });

  it("writes the directory filters to the address bar", async () => {
    const user = userEvent.setup();
    view({ defaultCity: "Vijayawada" });
    await card();
    expect(window.location.search).toBe("?city=Vijayawada");
    await user.selectOptions(byId("dir-category"), "catering");
    await user.clear(byId("dir-city"));
    await user.type(screen.getByRole("searchbox", { name: "Search shared vendors by name" }), "ka");
    expect(window.location.search).toBe("?category=catering&city=&q=ka");
  });

  it("starts from the address bar's filters (Back from a vendor page)", async () => {
    address = new URLSearchParams("category=catering&city=Qa%20Town&q=ka");
    view({ defaultCity: "Vijayawada" });
    await card();
    expect(byId<HTMLSelectElement>("dir-category").value).toBe("catering");
    expect(byId<HTMLSelectElement>("maps-category").value).toBe("catering");
    expect(byId<HTMLInputElement>("dir-city").value).toBe("Qa Town");
    expect(byId<HTMLInputElement>("maps-city").value).toBe("Qa Town");
    const first = browses()[0]!;
    expect([first.get("category"), first.get("city"), first.get("q")]).toEqual([
      "catering",
      "Qa Town",
      "ka",
    ]);
  });

  it("cleans odd address-bar values instead of failing", () => {
    expect(directoryFiltersFrom(new URLSearchParams("q=x"))).toBeUndefined();
    expect(
      directoryFiltersFrom(
        new URLSearchParams(`category=bogus&city=%00Qa%01%20Town&q=${"x".repeat(300)}`),
      ),
    ).toEqual({ category: "", city: "Qa Town", q: "x".repeat(100) });
  });

  it("does not ask for the next page with a cursor that belongs to older filters", async () => {
    directory = (q) =>
      q.get("cursor")
        ? json(list([entry({ id: "f".repeat(24), name: "Page Two" })]))
        : json(list([entry()], "next"));
    const user = userEvent.setup();
    view();
    await card();
    // Typing, then pressing Load more before the new search has been sent.
    await user.type(screen.getByRole("searchbox", { name: "Search shared vendors by name" }), "ka");
    await user.click(screen.getByRole("button", { name: "Load more" }));
    expect(browses().filter((b) => b.get("cursor") && b.get("q") === "ka")).toHaveLength(0);
    await waitFor(() => expect(browses().at(-1)!.get("q")).toBe("ka"));
  });

  it("opens the vendor page once a later load brings its id", async () => {
    const user = userEvent.setup();
    answers[`POST /api/shared-vendors/${ID}/add`] = () =>
      failure(409, "VENDOR_ALREADY_ADDED", "This vendor is already in your list.");
    const { rerender } = render(
      <SharedVendorCard item={entry()} reported={false} onReport={vi.fn()} />,
    );
    await user.click(screen.getByRole("button", { name: "Add Katha Studios to my vendors" }));
    expect(await screen.findByRole("link", { name: "Open vendor Katha Studios" })).toHaveAttribute(
      "href",
      "/vendors?q=Katha%20Studios",
    );
    rerender(
      <SharedVendorCard
        item={entry({ inMyList: true, myVendorId: "m".repeat(24) })}
        reported={false}
        onReport={vi.fn()}
      />,
    );
    expect(screen.getByRole("link", { name: "Open vendor Katha Studios" })).toHaveAttribute(
      "href",
      `/vendors/${"m".repeat(24)}`,
    );
  });
});
