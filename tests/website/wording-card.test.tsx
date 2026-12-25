// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WebsiteView } from "@/components/website/WebsiteView";
import { WordingCard } from "@/components/website/WordingCard";
import { LANGUAGES } from "@/modules/website/languages";
import { CATEGORIES, CATEGORY_LABELS, THEME_LIST } from "@/modules/website/themes";
import { COUPLE, failure, fakeApi, json, site } from "./helpers";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const SITE = "GET /api/wedding/website";
const PATCH = "PATCH /api/wedding/website";
const mount = () => render(<WebsiteView couple={COUPLE} isAdmin />);
const ready = async () => screen.findByRole("heading", { name: "Wording and symbol" });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("wording and symbol card", () => {
  it("lets go of the unsaved-changes guard when it leaves the page", async () => {
    const onDirty = vi.fn();
    const user = userEvent.setup();
    const { unmount } = render(
      <WordingCard website={site()} theme="kalyanam" onSaved={vi.fn()} onDirty={onDirty} />,
    );
    await user.type(screen.getByLabelText(/A line of blessing/), "Blessed");
    expect(onDirty).toHaveBeenLastCalledWith(true);
    unmount();
    expect(onDirty).toHaveBeenLastCalledWith(false);
  });

  it("lists exactly the language table, with native and English names", async () => {
    fakeApi({ [SITE]: () => json({ website: site() }) });
    mount();
    await ready();
    const select = screen.getByLabelText(/Names in another language/);
    const options = within(select).getAllByRole("option").slice(1);
    expect(options.map((o) => (o as HTMLOptionElement).value)).toEqual(
      LANGUAGES.map((l) => l.code),
    );
    expect(within(select).getByRole("option", { name: "తెలుగు · Telugu" })).toBeInTheDocument();
    expect(within(select).getByRole("option", { name: "اردو · Urdu" })).toBeInTheDocument();
  });

  it("keeps the names field off until a language is chosen, then sets placeholder, lang and dir", async () => {
    fakeApi({ [SITE]: () => json({ website: site() }) });
    const user = userEvent.setup();
    mount();
    await ready();
    const names = screen.getByLabelText(/Your names in that language/);
    expect(names).toBeDisabled();
    expect(screen.getByText("Choose a language first")).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(/Names in another language/), "ur");
    expect(names).toBeEnabled();
    expect(names).toHaveAttribute("lang", "ur");
    expect(names).toHaveAttribute("dir", "rtl");
    expect(names).toHaveAttribute("placeholder", "رادھا & کرشن");
    expect(
      screen.getByText(
        "Type the names in this language using your phone or computer keyboard for it.",
      ),
    ).toBeInTheDocument();
  });

  it("clears the names when the language is cleared", async () => {
    fakeApi({
      [SITE]: () => json({ website: site({ secondaryLanguage: "te", secondaryNames: "రాధ" }) }),
    });
    const user = userEvent.setup();
    mount();
    await ready();
    const names = screen.getByLabelText(/Your names in that language/);
    expect(names).toHaveValue("రాధ");
    await user.selectOptions(screen.getByLabelText(/Names in another language/), "");
    expect(names).toHaveValue("");
    expect(names).toBeDisabled();
  });

  it("warns about the wrong script but still saves", async () => {
    const api = fakeApi({
      [SITE]: () => json({ website: site() }),
      [PATCH]: () =>
        json({ website: site({ secondaryLanguage: "te", secondaryNames: "Radha & Krishna" }) }),
    });
    const user = userEvent.setup();
    mount();
    await ready();
    await user.selectOptions(screen.getByLabelText(/Names in another language/), "te");
    await user.type(screen.getByLabelText(/Your names in that language/), "Radha & Krishna");
    expect(screen.getByText(/don’t look like Telugu/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save wording" }));
    await waitFor(() => expect(api.called("PATCH", "/api/wedding/website")).toHaveLength(1));
    expect(api.called("PATCH", "/api/wedding/website")[0]!.body).toMatchObject({
      secondaryLanguage: "te",
      secondaryNames: "Radha & Krishna",
    });
  });

  it("does not warn for digits, spaces, & and -, or for the right script", async () => {
    fakeApi({ [SITE]: () => json({ website: site() }) });
    const user = userEvent.setup();
    mount();
    await ready();
    await user.selectOptions(screen.getByLabelText(/Names in another language/), "te");
    await user.type(screen.getByLabelText(/Your names in that language/), "రాధ 2 & - కృష్ణ");
    expect(screen.queryByText(/don’t look like/)).not.toBeInTheDocument();
  });

  it("shows muted errors for HTML, web addresses and long text, and blocks saving", async () => {
    fakeApi({ [SITE]: () => json({ website: site() }) });
    const user = userEvent.setup();
    mount();
    await ready();
    const save = screen.getByRole("button", { name: "Save wording" });
    await user.type(screen.getByLabelText(/A line of blessing/), "<b>hi</b>");
    expect(screen.getByText("Use plain text: no HTML.")).toBeInTheDocument();
    expect(save).toBeDisabled();
    await user.clear(screen.getByLabelText(/A line of blessing/));
    await user.type(screen.getByLabelText(/Hosted by/), "visit www.example.com");
    expect(screen.getByText("Use plain text: no web addresses.")).toBeInTheDocument();
    expect(save).toBeDisabled();
    await user.clear(screen.getByLabelText(/Hosted by/));
    await user.type(screen.getByLabelText(/A line of blessing/), "a".repeat(81));
    expect(screen.getByText("Use at most 80 characters.")).toBeInTheDocument();
  });

  it("has the placeholders and the privacy line, and saves the six fields", async () => {
    const api = fakeApi({
      [SITE]: () => json({ website: site() }),
      [PATCH]: () =>
        json({
          website: site({
            blessingLine: "Blessed",
            symbol: "lotus",
            showCountdown: false,
          }),
        }),
    });
    const user = userEvent.setup();
    mount();
    await ready();
    expect(
      screen.getByText("Everything on this page is visible to anyone with your link."),
    ).toBeInTheDocument();
    expect(screen.getByPlaceholderText("With the blessings of our elders")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Together with their families")).toBeInTheDocument();
    await user.type(screen.getByLabelText(/A line of blessing/), "  Blessed ");
    await user.click(screen.getByRole("radio", { name: "Lotus" }));
    await user.click(screen.getByRole("switch", { name: /Show a countdown/ }));
    await user.click(screen.getByRole("button", { name: "Save wording" }));
    await waitFor(() => expect(api.called("PATCH", "/api/wedding/website")).toHaveLength(1));
    expect(api.called("PATCH", "/api/wedding/website")[0]!.body).toEqual({
      blessingLine: "Blessed",
      hostsLine: "",
      secondaryLanguage: null,
      secondaryNames: "",
      symbol: "lotus",
      showCountdown: false,
    });
    expect(await screen.findByText("Wording saved")).toBeInTheDocument();
  });

  it("shows a server message for a field", async () => {
    fakeApi({
      [SITE]: () => json({ website: site({ secondaryLanguage: "te" }) }),
      [PATCH]: () =>
        failure("VALIDATION_FAILED", "Check the fields.", 400, {
          secondaryNames: "Choose a language first.",
        }),
    });
    const user = userEvent.setup();
    mount();
    await ready();
    await user.type(screen.getByLabelText(/Your names in that language/), "రాధ");
    await user.click(screen.getByRole("button", { name: "Save wording" }));
    expect(await screen.findByText("Choose a language first.")).toBeInTheDocument();
  });

  it("offers every symbol but never Ganesha while Grace is the chosen theme", async () => {
    fakeApi({ [SITE]: () => json({ website: site() }) });
    const user = userEvent.setup();
    mount();
    await ready();
    const picker = screen.getByRole("radiogroup", { name: "Symbol" });
    const names = () =>
      within(picker)
        .getAllByRole("radio")
        .map((r) => (r as HTMLInputElement).value);
    expect(names()).toEqual([
      "",
      "none",
      "kalash",
      "lotus",
      "om",
      "ganesha",
      "cross",
      "rings",
      "dove",
      "leaf",
    ]);
    await user.click(
      within(screen.getByRole("radiogroup", { name: "Theme" })).getByRole("radio", {
        name: /Grace/,
      }),
    );
    expect(names()).not.toContain("ganesha");
    expect(names()).toContain("cross");
  });
});

describe("a symbol the chosen theme never draws", () => {
  it("shows Theme's own as selected on Grace and keeps the saved Ganesha", async () => {
    const api = fakeApi({
      [SITE]: () => json({ website: site({ symbol: "ganesha" }) }),
      [PATCH]: () => json({ website: site({ symbol: "ganesha", showCountdown: false }) }),
    });
    const user = userEvent.setup();
    mount();
    await ready();
    expect(screen.getByRole("radio", { name: "Ganesha" })).toBeChecked();
    await user.click(
      within(screen.getByRole("radiogroup", { name: "Theme" })).getByRole("radio", {
        name: /Grace/,
      }),
    );
    expect(screen.getByRole("radio", { name: "Theme’s own" })).toBeChecked();
    await user.click(screen.getByRole("switch", { name: /Show a countdown/ }));
    await user.click(screen.getByRole("button", { name: "Save wording" }));
    await waitFor(() => expect(api.called("PATCH", "/api/wedding/website")).toHaveLength(1));
    expect(api.called("PATCH", "/api/wedding/website")[0]!.body).toMatchObject({
      symbol: "ganesha",
    });
  });
});

describe("the look card with nine themes", () => {
  it("lists exactly the themes list and filters by category chip", async () => {
    fakeApi({ [SITE]: () => json({ website: site() }) });
    const user = userEvent.setup();
    mount();
    await ready();
    const group = screen.getByRole("radiogroup", { name: "Theme" });
    const values = () =>
      within(group)
        .getAllByRole("radio")
        .map((r) => (r as HTMLInputElement).value);
    expect(values()).toEqual(THEME_LIST.map((t) => t.id));
    const chips = within(screen.getByRole("group", { name: "Filter themes" })).getAllByRole(
      "button",
    );
    expect(chips.map((c) => c.textContent)).toEqual([
      "All",
      ...CATEGORIES.map((c) => CATEGORY_LABELS[c]),
    ]);
    for (const category of CATEGORIES) {
      await user.click(screen.getByRole("button", { name: CATEGORY_LABELS[category] }));
      const expected = THEME_LIST.filter(
        (t) => t.look.category === category || t.id === "kalyanam",
      );
      expect(values()).toEqual(expected.map((t) => t.id));
    }
    await user.click(screen.getByRole("button", { name: "All" }));
    expect(values()).toHaveLength(9);
    expect(CATEGORIES).toEqual(["traditional", "floral", "christian", "modern", "simple"]);
  });
});
