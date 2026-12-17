// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COVER_FAILED_MESSAGE } from "@/components/website/CoverCard";
import { WebsiteView } from "@/components/website/WebsiteView";
import { COVER_COMPRESSION, ImageError, UNREADABLE_MESSAGE } from "@/lib/image-compress";
import { THEMES } from "@/modules/weddings/schema";
import { THEME_LIST } from "@/modules/website/themes";
import { COUPLE, EVENTS, failure, fakeApi, json, site } from "./helpers";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const compress = vi.hoisted(() => vi.fn());
vi.mock("@/lib/image-compress", async (original) => ({
  ...(await original<typeof import("@/lib/image-compress")>()),
  compressImage: compress,
}));

const SITE = "GET /api/wedding/website";
const mount = (isAdmin = true) => render(<WebsiteView couple={COUPLE} isAdmin={isAdmin} />);
const ready = async () => screen.findByRole("heading", { name: "Status" });
const slugCheck = (slug: string, answer: () => Response) => ({
  [`GET /api/wedding/slug-available?slug=${slug}`]: answer,
});

beforeEach(() => {
  push.mockReset();
  compress.mockReset().mockResolvedValue(new Blob(["jpeg"], { type: "image/jpeg" }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("loading and errors", () => {
  it("shows a skeleton, then the page", async () => {
    fakeApi({ [SITE]: () => json({ website: site() }) });
    mount();
    expect(screen.getByRole("status", { name: /loading/i })).toBeInTheDocument();
    await ready();
    expect(screen.queryByRole("status", { name: /loading/i })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Your wedding website");
    expect(
      screen.getByText("Share one link with every guest. Nothing private is ever shown."),
    ).toBeInTheDocument();
  });

  it("shows a page-level error with Try again", async () => {
    let fail = true;
    fakeApi({
      [SITE]: () =>
        fail ? failure("SERVER_ERROR", "Something went wrong.", 500) : json({ website: site() }),
    });
    mount();
    expect(await screen.findByText("Something went wrong.")).toBeInTheDocument();
    fail = false;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await ready();
  });
});

describe("status card", () => {
  it("shows a published site with its full address, Copy link and Open site", async () => {
    fakeApi({ [SITE]: () => json({ website: site() }) });
    mount();
    await ready();
    expect(screen.getByTestId("site-address")).toHaveTextContent(
      "http://localhost:3000/w/radha-krishna",
    );
    expect(screen.getByText("Published")).toBeInTheDocument();
    const open = screen.getByRole("link", { name: /Open site/ });
    expect(open).toHaveAttribute("href", "http://localhost:3000/w/radha-krishna");
    expect(open).toHaveAttribute("target", "_blank");
    expect(open).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByRole("button", { name: /Copy link/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Unpublish" })).toBeInTheDocument();
  });

  it("shows an unpublished site without Open site, with Publish site", async () => {
    fakeApi({ [SITE]: () => json({ website: site({ published: false }) }) });
    mount();
    await ready();
    expect(screen.getByText("Unpublished")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Open site/ })).not.toBeInTheDocument();
    // An unpublished site can still be looked at by its members.
    const preview = screen.getByRole("link", { name: /Preview/ });
    expect(preview.getAttribute("href")).toMatch(/^\/w\/[a-z0-9-]+\?preview=1$/);
    expect(preview).toHaveAttribute("target", "_blank");
    expect(screen.queryByRole("button", { name: /Copy link/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Publish site" })).toBeInTheDocument();
  });

  it("copies the link and says so", async () => {
    fakeApi({ [SITE]: () => json({ website: site() }) });
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    mount();
    await ready();
    await user.click(screen.getByRole("button", { name: /Copy link/ }));
    expect(writeText).toHaveBeenCalledWith("http://localhost:3000/w/radha-krishna");
    expect(await screen.findByText("Link copied")).toBeInTheDocument();
  });

  it("asks before unpublishing, and Keep published changes nothing", async () => {
    const api = fakeApi({ [SITE]: () => json({ website: site() }) });
    const user = userEvent.setup();
    mount();
    await ready();
    await user.click(screen.getByRole("button", { name: "Unpublish" }));
    const dialog = screen.getByRole("dialog", { name: "Unpublish your site?" });
    expect(dialog).toHaveTextContent(
      "Guests who open your link will see a “not available” message. You can publish again any time.",
    );
    await user.click(within(dialog).getByRole("button", { name: "Keep published" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(api.calls.filter((c) => c.method === "POST")).toHaveLength(0);
  });

  it("unpublishes after the confirm, then publishes again with no dialog", async () => {
    const api = fakeApi({
      [SITE]: () => json({ website: site() }),
      "POST /api/wedding/website/unpublish": () => json({ website: site({ published: false }) }),
      "POST /api/wedding/website/publish": () => json({ website: site({ published: true }) }),
    });
    const user = userEvent.setup();
    mount();
    await ready();
    await user.click(screen.getByRole("button", { name: "Unpublish" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("button", { name: "Unpublish" }).className).toMatch(/bg-error/);
    await user.click(within(dialog).getByRole("button", { name: "Unpublish" }));
    expect(await screen.findByRole("button", { name: "Publish site" })).toBeInTheDocument();
    expect(api.called("POST", "/api/wedding/website/unpublish")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Publish site" }));
    expect(await screen.findByRole("button", { name: "Unpublish" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows a server refusal in the dialog and keeps it open", async () => {
    fakeApi({
      [SITE]: () => json({ website: site() }),
      "POST /api/wedding/website/unpublish": () => failure("FORBIDDEN", "You can't do that.", 403),
    });
    const user = userEvent.setup();
    mount();
    await ready();
    await user.click(screen.getByRole("button", { name: "Unpublish" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Unpublish" }));
    expect(await screen.findByText("You can't do that.")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

describe("a Manager", () => {
  it("sees the status and address read-only, but can still change the look", async () => {
    fakeApi({ [SITE]: () => json({ website: site() }) });
    mount(false);
    await ready();
    expect(screen.getAllByText("Only Admins can change this.")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Unpublish" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save address" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Website address")).toHaveAttribute("readonly");
    expect(screen.getByRole("link", { name: /Open site/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save theme" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save links" })).toBeInTheDocument();
  });
});

describe("address card", () => {
  const type = async (user: ReturnType<typeof userEvent.setup>, text: string) => {
    const input = screen.getByLabelText("Website address");
    await user.clear(input);
    await user.type(input, text);
  };

  it("shows the fixed prefix and helper text, and Save address is off until it changes", async () => {
    fakeApi({ [SITE]: () => json({ website: site() }) });
    mount();
    await ready();
    expect(screen.getByDisplayValue("radha-krishna")).toBeInTheDocument();
    expect(screen.getByText("http://localhost:3000/w/")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Letters, numbers and hyphens. Changing this breaks links you’ve already shared.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save address" })).toBeDisabled();
  });

  it("checks after typing: Checking…, then Available enables Save", async () => {
    fakeApi({
      [SITE]: () => json({ website: site() }),
      ...slugCheck("our-day", () => json({ available: true })),
    });
    const user = userEvent.setup();
    mount();
    await ready();
    await type(user, "our-day");
    expect(screen.getByText("Checking…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save address" })).toBeDisabled();
    expect(await screen.findByText("Available")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save address" })).toBeEnabled();
  });

  it("sends one check after the pause, not one per key", async () => {
    const api = fakeApi({
      [SITE]: () => json({ website: site() }),
      ...slugCheck("our-day", () => json({ available: true })),
    });
    const user = userEvent.setup();
    mount();
    await ready();
    await type(user, "our-day");
    await screen.findByText("Available");
    expect(api.calls.filter((c) => c.url.includes("slug-available"))).toHaveLength(1);
  });

  it("says when an address is taken and offers the suggestion", async () => {
    fakeApi({
      [SITE]: () => json({ website: site() }),
      ...slugCheck("taken-one", () => json({ available: false, suggestion: "taken-one-2" })),
      ...slugCheck("taken-one-2", () => json({ available: true })),
    });
    const user = userEvent.setup();
    mount();
    await ready();
    await type(user, "taken-one");
    expect(await screen.findByText(/That address is already taken\./)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save address" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "taken-one-2" }));
    expect(await screen.findByText("Available")).toBeInTheDocument();
    expect(screen.getByLabelText("Website address")).toHaveValue("taken-one-2");
  });

  it("refuses a badly written address on the page, without asking the server", async () => {
    const api = fakeApi({ [SITE]: () => json({ website: site() }) });
    const user = userEvent.setup();
    mount();
    await ready();
    await type(user, "radha & krishna!");
    expect(await screen.findByText("Use letters, numbers and hyphens only.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save address" })).toBeDisabled();
    expect(api.calls.filter((c) => c.url.includes("slug-available"))).toHaveLength(0);
  });

  it("shows the server's message for a reserved word or a rate limit", async () => {
    fakeApi({
      [SITE]: () => json({ website: site() }),
      ...slugCheck("admin", () => failure("SLUG_RESERVED", "That address can't be used.")),
      ...slugCheck("slow-down", () => failure("RATE_LIMITED", "Too many.", 429)),
    });
    const user = userEvent.setup();
    mount();
    await ready();
    await type(user, "admin");
    expect(await screen.findByText("That address can't be used.")).toBeInTheDocument();
    await type(user, "slow-down");
    expect(await screen.findByText(/checking addresses very quickly/)).toBeInTheDocument();
  });

  it("doesn't keep a busy answer: Check again asks the server once more", async () => {
    let busy = true;
    const api = fakeApi({
      [SITE]: () => json({ website: site() }),
      ...slugCheck("our-day", () =>
        busy ? failure("RATE_LIMITED", "Too many.", 429) : json({ available: true }),
      ),
    });
    const user = userEvent.setup();
    mount();
    await ready();
    await type(user, "our-day");
    expect(await screen.findByText(/checking addresses very quickly/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save address" })).toBeDisabled();
    busy = false;
    await user.click(screen.getByRole("button", { name: "Check again" }));
    expect(await screen.findByText("Available")).toBeInTheDocument();
    expect(api.calls.filter((c) => c.url.includes("slug-available"))).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Save address" })).toBeEnabled();
  });

  it("saves an unpublished site's new address straight away", async () => {
    const api = fakeApi({
      [SITE]: () => json({ website: site({ published: false }) }),
      ...slugCheck("our-day", () => json({ available: true })),
      "PUT /api/wedding/website/slug": () =>
        json({
          website: site({
            published: false,
            slug: "our-day",
            url: "http://localhost:3000/w/our-day",
          }),
        }),
    });
    const user = userEvent.setup();
    mount();
    await ready();
    await type(user, "our-day");
    await screen.findByText("Available");
    await user.click(screen.getByRole("button", { name: "Save address" }));
    await waitFor(() =>
      expect(api.called("PUT", "/api/wedding/website/slug")[0]?.body).toEqual({ slug: "our-day" }),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId("site-address")).toHaveTextContent("/w/our-day"));
    expect(await screen.findByText("Address saved")).toBeInTheDocument();
  });

  it("asks a second time when the site is published, and Keep leaves it unchanged", async () => {
    const api = fakeApi({
      [SITE]: () => json({ website: site() }),
      ...slugCheck("our-day", () => json({ available: true })),
      "PUT /api/wedding/website/slug": () =>
        json({ website: site({ slug: "our-day", url: "http://localhost:3000/w/our-day" }) }),
    });
    const user = userEvent.setup();
    mount();
    await ready();
    await type(user, "our-day");
    await screen.findByText("Available");
    await user.click(screen.getByRole("button", { name: "Save address" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent(
      "Changing your address breaks links you’ve already shared. Save anyway?",
    );
    await user.click(within(dialog).getByRole("button", { name: "Keep current address" }));
    expect(api.called("PUT", "/api/wedding/website/slug")).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Save address" }));
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Save anyway" }),
    );
    await waitFor(() => expect(api.called("PUT", "/api/wedding/website/slug")).toHaveLength(1));
  });

  it("goes back to Taken if the server says the address was just taken", async () => {
    fakeApi({
      [SITE]: () => json({ website: site({ published: false }) }),
      ...slugCheck("our-day", () => json({ available: true })),
      "PUT /api/wedding/website/slug": () => failure("SLUG_TAKEN", "Taken.", 409),
    });
    const user = userEvent.setup();
    mount();
    await ready();
    await type(user, "our-day");
    await screen.findByText("Available");
    await user.click(screen.getByRole("button", { name: "Save address" }));
    expect(await screen.findByText(/That address is already taken\./)).toBeInTheDocument();
  });
});

describe("look card", () => {
  it("shows four themes as a radio group with their mood, and Kalyanam selected", async () => {
    fakeApi({ [SITE]: () => json({ website: site() }) });
    mount();
    await ready();
    const group = screen.getByRole("radiogroup", { name: "Theme" });
    expect(within(group).getAllByRole("radio")).toHaveLength(4);
    expect(within(group).getByRole("radio", { name: /Kalyanam/ })).toBeChecked();
    expect(within(group).getByRole("radio", { name: /Studio/ })).toHaveAccessibleName(/Modern/);
    expect(within(group).getByRole("radio", { name: /Jasmine/ })).toHaveAccessibleName(
      /Traditional/,
    );
  });

  it("lists the tiles from the themes list, and enables Save for each theme that isn't saved", async () => {
    fakeApi({ [SITE]: () => json({ website: site() }) });
    const user = userEvent.setup();
    mount();
    await ready();
    const group = screen.getByRole("radiogroup", { name: "Theme" });
    const names = within(group)
      .getAllByRole("radio")
      .map((r) => (r as HTMLInputElement).value);
    expect(names).toEqual(THEME_LIST.map((t) => t.id));
    expect(names).toEqual([...THEMES]);
    expect(screen.getByText(/This is your current theme/)).toBeInTheDocument();
    for (const { id, look } of THEME_LIST) {
      if (id === "kalyanam") continue;
      await user.click(within(group).getByRole("radio", { name: new RegExp(look.label) }));
      expect(screen.getByRole("button", { name: "Save theme" })).toBeEnabled();
      expect(screen.queryByText(/This is your current theme/)).not.toBeInTheDocument();
    }
  });

  it("says why Save theme is off when the picked theme is the saved one", async () => {
    fakeApi({ [SITE]: () => json({ website: site({ theme: "blush" }) }) });
    mount();
    await ready();
    expect(screen.getByRole("radio", { name: /Blush/ })).toBeChecked();
    expect(screen.getByRole("button", { name: "Save theme" })).toBeDisabled();
    expect(screen.getByText(/This is your current theme/)).toBeInTheDocument();
  });

  it("updates the preview at once, and only Save theme sends it", async () => {
    const api = fakeApi({
      [SITE]: () => json({ website: site() }),
      "PATCH /api/wedding/website": () => json({ website: site({ theme: "studio" }) }),
    });
    const user = userEvent.setup();
    mount();
    await ready();
    expect(screen.getByTestId("preview")).toHaveAttribute("data-theme", "kalyanam");
    expect(screen.getByRole("button", { name: "Save theme" })).toBeDisabled();
    await user.click(screen.getByRole("radio", { name: /Studio/ }));
    expect(screen.getByTestId("preview")).toHaveAttribute("data-theme", "studio");
    expect(api.called("PATCH", "/api/wedding/website")).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Save theme" }));
    await waitFor(() =>
      expect(api.called("PATCH", "/api/wedding/website")[0]?.body).toEqual({ theme: "studio" }),
    );
    expect(await screen.findByText("Theme saved")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save theme" })).toBeDisabled();
  });

  it("keeps a theme you picked but haven't saved when another card saves", async () => {
    fakeApi({
      [SITE]: () => json({ website: site({ published: false }) }),
      "POST /api/wedding/website/publish": () => json({ website: site({ published: true }) }),
    });
    const user = userEvent.setup();
    mount();
    await ready();
    await user.click(screen.getByRole("radio", { name: /Blush/ }));
    await user.click(screen.getByRole("button", { name: "Publish site" }));
    expect(await screen.findByRole("button", { name: "Unpublish" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Blush/ })).toBeChecked();
    expect(screen.getByTestId("preview")).toHaveAttribute("data-theme", "blush");
    expect(screen.getByRole("button", { name: "Save theme" })).toBeEnabled();
  });

  it("moves between tiles with the arrow keys", async () => {
    fakeApi({ [SITE]: () => json({ website: site() }) });
    const user = userEvent.setup();
    mount();
    await ready();
    screen.getByRole("radio", { name: /Kalyanam/ }).focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: /Jasmine/ })).toBeChecked();
    expect(screen.getByTestId("preview")).toHaveAttribute("data-theme", "jasmine");
  });
});

describe("preview", () => {
  it("is built from the real names, date and first two events", async () => {
    fakeApi({ [SITE]: () => json({ website: site() }) });
    mount();
    await ready();
    const preview = screen.getByTestId("preview");
    expect(preview).toHaveTextContent("Radha & Krishna");
    expect(preview).toHaveTextContent("14 February 2027");
    expect(preview).toHaveTextContent("We would love to celebrate with you");
    expect(preview).toHaveTextContent("Haldi");
    expect(preview).toHaveTextContent("Muhurtham");
    expect(preview).not.toHaveTextContent("Reception");
  });
});

describe("cover photo", () => {
  const file = new File(["raw"], "us.HEIC", { type: "image/heic" });
  const pick = () =>
    fireEvent.change(screen.getByLabelText("Choose a cover photo"), { target: { files: [file] } });
  const uploadAnswers = () => ({
    "POST /api/files/upload-url": () =>
      json(
        {
          fileId: "cover-file",
          uploadUrl: "https://storage.test/put",
          headers: { "Content-Type": "image/jpeg" },
        },
        201,
      ),
    "PUT https://storage.test/put": () => new Response(null, { status: 200 }),
    "POST /api/files/cover-file/confirm": () => json({ file: {} }),
    "PUT /api/wedding/website/cover": () => json({ website: site({ coverFileId: "cover-file" }) }),
    "GET /api/files/cover-file/download-url": () => json({ url: "https://storage.test/view" }),
  });

  it("shows a calm placeholder and Add photo when there is none", async () => {
    fakeApi({ [SITE]: () => json({ website: site() }) });
    mount();
    await ready();
    expect(screen.getByText("No cover photo yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add photo" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remove photo" })).not.toBeInTheDocument();
    expect(
      screen.getByText(/A landscape photo works best, ideally the two of you outdoors/),
    ).toBeInTheDocument();
  });

  it("shows the saved photo through a signed link fetched on load", async () => {
    const api = fakeApi({
      [SITE]: () => json({ website: site({ coverFileId: "cover-file" }) }),
      "GET /api/files/cover-file/download-url": () => json({ url: "https://storage.test/view" }),
    });
    mount();
    await ready();
    const img = (await screen.findByAltText("Your cover photo")) as HTMLImageElement;
    expect(img.src).toBe("https://storage.test/view");
    expect(img).toHaveAttribute("referrerpolicy", "no-referrer");
    expect(api.called("GET", "/api/files/cover-file/download-url")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Replace photo" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove photo" })).toBeInTheDocument();
  });

  it("shrinks, uploads, confirms, then sets the cover", async () => {
    const api = fakeApi({ [SITE]: () => json({ website: site() }), ...uploadAnswers() });
    mount();
    await ready();
    pick();
    expect(await screen.findByText("Cover photo saved")).toBeInTheDocument();
    expect(compress).toHaveBeenCalledWith(file, undefined, COVER_COMPRESSION);
    expect(api.called("POST", "/api/files/upload-url")[0]?.body).toEqual({
      purpose: "cover",
      contentType: "image/jpeg",
      sizeBytes: 4,
      fileName: "us.jpg",
    });
    expect(api.called("PUT", "https://storage.test/put")).toHaveLength(1);
    expect(api.called("POST", "/api/files/cover-file/confirm")).toHaveLength(1);
    expect(api.called("PUT", "/api/wedding/website/cover")[0]?.body).toEqual({
      fileId: "cover-file",
    });
    expect(await screen.findByAltText("Your cover photo")).toBeInTheDocument();
    // The file is the cover now: nothing deletes it.
    expect(api.called("DELETE", "/api/files/cover-file")).toHaveLength(0);
  });

  it("shows the muted failure message with a retry when the upload fails", async () => {
    let fail = true;
    const api = fakeApi({
      [SITE]: () => json({ website: site() }),
      ...uploadAnswers(),
      "PUT https://storage.test/put": () => new Response(null, { status: fail ? 500 : 200 }),
      "DELETE /api/files/cover-file": () => new Response(null, { status: 204 }),
    });
    const user = userEvent.setup();
    mount();
    await ready();
    pick();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(COVER_FAILED_MESSAGE);
    expect(COVER_FAILED_MESSAGE).toBe("We couldn’t upload that photo. Try a JPG or PNG.");
    expect(alert.className).toMatch(/bg-error-bg/);
    fail = false;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Cover photo saved")).toBeInTheDocument();
    expect(api.called("PUT", "/api/wedding/website/cover")).toHaveLength(1);
  });

  it("explains a photo the browser can't read", async () => {
    fakeApi({ [SITE]: () => json({ website: site() }) });
    compress.mockRejectedValue(new ImageError("unreadable", UNREADABLE_MESSAGE));
    mount();
    await ready();
    pick();
    expect(await screen.findByText(UNREADABLE_MESSAGE)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("removes the cover after a small confirm", async () => {
    const api = fakeApi({
      [SITE]: () => json({ website: site({ coverFileId: "cover-file" }) }),
      "GET /api/files/cover-file/download-url": () => json({ url: "https://storage.test/view" }),
      "DELETE /api/wedding/website/cover": () => json({ website: site() }),
    });
    const user = userEvent.setup();
    mount();
    await ready();
    await screen.findByAltText("Your cover photo");
    await user.click(screen.getByRole("button", { name: "Remove photo" }));
    const dialog = screen.getByRole("dialog", { name: "Remove your cover photo?" });
    await user.click(within(dialog).getByRole("button", { name: "Keep photo" }));
    expect(api.called("DELETE", "/api/wedding/website/cover")).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Remove photo" }));
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Remove photo" }),
    );
    expect(await screen.findByText("Cover photo removed")).toBeInTheDocument();
    expect(screen.getByText("No cover photo yet")).toBeInTheDocument();
  });
});

describe("what guests see", () => {
  it("shows the names and date, with a link to Settings", async () => {
    fakeApi({ [SITE]: () => json({ website: site() }) });
    mount();
    await ready();
    const card = screen.getByRole("heading", { name: "What guests see" }).closest("section")!;
    expect(card).toHaveTextContent("Radha & Krishna");
    expect(card).toHaveTextContent("14 February 2027");
    expect(within(card).getByRole("link", { name: "Settings" })).toHaveAttribute(
      "href",
      "/settings",
    );
  });
});

describe("events and live stream", () => {
  const linkUrl = (id: string) => `PUT /api/wedding/website/live-links/${id}`;
  const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement;
  const ID_B = "b".repeat(24);
  const ID_A = "a".repeat(24);

  it("lists every event with its date and a field", async () => {
    fakeApi({ [SITE]: () => json({ website: site() }) });
    mount();
    await ready();
    for (const e of EVENTS) expect(field(e.name)).toBeInTheDocument();
    expect(screen.getAllByPlaceholderText("Paste a YouTube link, optional")).toHaveLength(3);
    expect(screen.getByRole("button", { name: "Save links" })).toBeDisabled();
  });

  it("shows 'Live link set' for a saved link", async () => {
    const withLink = site();
    withLink.liveLinks[1]!.youtubeLink = "https://www.youtube.com/watch?v=jfKfPfyJRdk";
    fakeApi({ [SITE]: () => json({ website: withLink }) });
    mount();
    await ready();
    expect(screen.getAllByText("Live link set")).toHaveLength(1);
    expect(field("Muhurtham").value).toBe("https://www.youtube.com/watch?v=jfKfPfyJRdk");
  });

  it("sends only the rows that changed, and keeps the link the server normalised", async () => {
    const api = fakeApi({
      [SITE]: () => json({ website: site() }),
      [linkUrl(ID_B)]: () =>
        json({
          liveLink: {
            eventId: ID_B,
            youtubeLink: "https://www.youtube.com/watch?v=jfKfPfyJRdk",
            embedUrl: "https://www.youtube-nocookie.com/embed/jfKfPfyJRdk",
          },
        }),
    });
    const user = userEvent.setup();
    mount();
    await ready();
    await user.type(field("Muhurtham"), "https://youtu.be/jfKfPfyJRdk");
    await user.click(screen.getByRole("button", { name: "Save links" }));
    expect(await screen.findByText("Live links saved")).toBeInTheDocument();
    const puts = api.calls.filter((c) => c.method === "PUT" && c.url.includes("live-links"));
    expect(puts).toHaveLength(1);
    expect(puts[0]!.body).toEqual({ url: "https://youtu.be/jfKfPfyJRdk" });
    expect(field("Muhurtham").value).toBe("https://www.youtube.com/watch?v=jfKfPfyJRdk");
    expect(screen.getByText("Live link set")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save links" })).toBeDisabled();
  });

  it("shows the field error under that field, and keeps what was typed", async () => {
    fakeApi({
      [SITE]: () => json({ website: site() }),
      [linkUrl(ID_A)]: () =>
        failure("VALIDATION_FAILED", "Some fields need fixing.", 400, {
          url: "Only youtube.com and youtu.be links can be used.",
        }),
    });
    const user = userEvent.setup();
    mount();
    await ready();
    await user.type(field("Haldi"), "https://vimeo.com/123456");
    await user.click(screen.getByRole("button", { name: "Save links" }));
    const error = await screen.findByText(
      "Enter a YouTube link, for example https://www.youtube.com/live/…",
    );
    expect(error).toHaveAttribute("role", "alert");
    expect(field("Haldi")).toHaveAttribute("aria-invalid", "true");
    expect(field("Haldi").value).toBe("https://vimeo.com/123456");
    expect(error.className).toMatch(/bg-error-bg/);
  });

  it("passes on the reason for a playlist or a channel", async () => {
    fakeApi({
      [SITE]: () => json({ website: site() }),
      [linkUrl(ID_A)]: () =>
        failure("VALIDATION_FAILED", "Some fields need fixing.", 400, {
          url: "Playlist links can't be used. Open the live video and copy its link.",
        }),
    });
    const user = userEvent.setup();
    mount();
    await ready();
    await user.type(field("Haldi"), "https://www.youtube.com/playlist?list=PLabc");
    await user.click(screen.getByRole("button", { name: "Save links" }));
    expect(await screen.findByText(/Playlist links can't be used/)).toBeInTheDocument();
  });

  it("clears a link by emptying the field", async () => {
    const withLink = site();
    withLink.liveLinks[1]!.youtubeLink = "https://www.youtube.com/watch?v=jfKfPfyJRdk";
    const api = fakeApi({
      [SITE]: () => json({ website: withLink }),
      [linkUrl(ID_B)]: () =>
        json({ liveLink: { eventId: ID_B, youtubeLink: null, embedUrl: null } }),
    });
    const user = userEvent.setup();
    mount();
    await ready();
    await user.clear(field("Muhurtham"));
    await user.click(screen.getByRole("button", { name: "Save links" }));
    await waitFor(() =>
      expect(api.called("PUT", `/api/wedding/website/live-links/${ID_B}`)[0]?.body).toEqual({
        url: null,
      }),
    );
    await waitFor(() => expect(screen.queryByText("Live link set")).not.toBeInTheDocument());
  });

  it("asks you to add events first when there are none", async () => {
    fakeApi({ [SITE]: () => json({ website: site({ liveLinks: [] }) }) });
    mount();
    await ready();
    expect(screen.getByText(/Add your events first/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to Events" })).toHaveAttribute("href", "/events");
    expect(screen.queryByRole("button", { name: "Save links" })).not.toBeInTheDocument();
  });
});

describe("photo gallery", () => {
  it("shows a switch that can't be turned on yet", async () => {
    fakeApi({ [SITE]: () => json({ website: site() }) });
    mount();
    await ready();
    const toggle = screen.getByRole("switch", { name: "Show the photo gallery on the site" });
    expect(toggle).toBeDisabled();
    expect(toggle).toHaveAttribute("aria-checked", "false");
    expect(screen.getByText("Available once guests can share photos.")).toBeInTheDocument();
  });
});

describe("unsaved changes", () => {
  it("warns before the tab is closed, but only with an edit", async () => {
    fakeApi({ [SITE]: () => json({ website: site() }) });
    const user = userEvent.setup();
    mount();
    await ready();
    const clean = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(clean);
    expect(clean.defaultPrevented).toBe(false);
    await user.click(screen.getByRole("radio", { name: /Blush/ }));
    const dirty = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(dirty);
    expect(dirty.defaultPrevented).toBe(true);
  });

  it("asks before following a link to another page, and Stay keeps the edit", async () => {
    fakeApi({ [SITE]: () => json({ website: site() }) });
    const user = userEvent.setup();
    mount();
    await ready();
    await user.type(screen.getByLabelText("Haldi"), "https://youtu.be/jfKfPfyJRdk");
    await user.click(screen.getByRole("link", { name: "Settings" }));
    const dialog = screen.getByRole("dialog", { name: "Leave without saving?" });
    expect(push).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Stay here" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect((screen.getByLabelText("Haldi") as HTMLInputElement).value).toBe(
      "https://youtu.be/jfKfPfyJRdk",
    );
    await user.click(screen.getByRole("link", { name: "Settings" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Leave" }));
    expect(push).toHaveBeenCalledWith("/settings");
  });

  it("lets a link through when nothing is unsaved", async () => {
    fakeApi({ [SITE]: () => json({ website: site() }) });
    const user = userEvent.setup();
    mount();
    await ready();
    await user.click(screen.getByRole("link", { name: "Settings" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
