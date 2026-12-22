// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ADJUST_HINT, CoverAdjuster, FIT_HINT } from "@/components/website/CoverAdjuster";
import { coverImageStyle } from "@/modules/website/cover";
import { failure, fakeApi, json, site } from "./helpers";

// jsdom has no PointerEvent: a mouse event with the two extra fields is close enough.
beforeEach(() => {
  class TestPointerEvent extends MouseEvent {
    pointerId: number;
    pointerType: string;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1;
      this.pointerType = init.pointerType ?? "mouse";
    }
  }
  vi.stubGlobal("PointerEvent", TestPointerEvent);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const FILE_ID = "f".repeat(24);
const URL_ = "https://storage.test/cover.jpg?signature=x";
const cover = (over = {}) => site({ coverFileId: FILE_ID, ...over });

const open = (props: Partial<Parameters<typeof CoverAdjuster>[0]> = {}) => {
  const onClose = vi.fn();
  const onSaved = vi.fn();
  render(
    <CoverAdjuster
      website={cover()}
      coverUrl={URL_}
      couple="Radha & Krishna"
      onClose={onClose}
      onSaved={onSaved}
      {...props}
    />,
  );
  return { onClose, onSaved };
};

const frames = () => ({
  desktop: screen.getByRole("group", { name: /On computers preview/ }),
  phone: screen.getByRole("group", { name: /On phones preview/ }),
});
const photo = (frame: HTMLElement) => frame.querySelector("img") as HTMLImageElement;

/** A portrait photo, 3000 x 4000, in frames of a known size. */
function measure(frame: HTMLElement, width: number, height: number) {
  frame.getBoundingClientRect = () => ({ width, height, left: 0, top: 0 }) as DOMRect;
  const img = photo(frame);
  Object.defineProperty(img, "naturalWidth", { value: 3000, configurable: true });
  Object.defineProperty(img, "naturalHeight", { value: 4000, configurable: true });
  fireEvent.load(img);
}
const measureBoth = () => {
  measure(frames().desktop, 640, 360);
  measure(frames().phone, 144, 304);
};

const ratio = (el: HTMLElement) => {
  const [a, b = "1"] = el.style.aspectRatio.split("/");
  return Number(a) / Number(b);
};
const position = (frame: HTMLElement) => photo(frame).style.objectPosition;
const saveButton = () => screen.getByRole("button", { name: "Save" });

describe("the adjuster dialog", () => {
  it("shows the photo in both frames with the guests' hint, labelled for screen readers", () => {
    open();
    const dialog = screen.getByRole("dialog", { name: "Adjust cover photo" });
    expect(within(dialog).getByText(ADJUST_HINT)).toBeInTheDocument();
    expect(ADJUST_HINT).toBe(
      "Drag to choose what guests see. Faces usually look best in the upper half of the frame.",
    );
    const { desktop, phone } = frames();
    expect(photo(desktop)).toHaveAttribute("src", URL_);
    expect(photo(phone)).toHaveAttribute("src", URL_);
    expect(screen.getByLabelText("Zoom")).toHaveAttribute("min", "1");
    expect(screen.getByLabelText("Zoom")).toHaveAttribute("max", "3");
    expect(screen.getByRole("button", { name: "Zoom in" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Zoom out" })).toBeInTheDocument();
  });

  it("draws both previews with the same component and the same framing as the site", () => {
    open({ website: cover({ coverFocusX: 30, coverFocusY: 60, coverZoom: 2 }) });
    const { desktop, phone } = frames();
    const expected = coverImageStyle({ focusX: 30, focusY: 60, zoom: 2 });
    for (const frame of [desktop, phone]) {
      expect(frame.querySelector("[data-cover-frame]")).toBeTruthy();
      const img = photo(frame);
      expect(img.style.objectPosition).toBe(expected.objectPosition);
      expect(img.style.transformOrigin).toBe(expected.transformOrigin);
      expect(img.style.transform).toBe(expected.transform);
      expect(img).toHaveClass("object-cover");
    }
    expect(photo(desktop).outerHTML.replace(/alt="[^"]*"/, "")).toBe(
      photo(phone).outerHTML.replace(/alt="[^"]*"/, ""),
    );
  });

  it("uses the frame shapes of the saved theme's family", () => {
    open({ website: cover({ theme: "kalyanam" }) });
    expect(ratio(frames().desktop)).toBeCloseTo(16 / 9);
    expect(ratio(frames().phone)).toBeCloseTo(9 / 19);
    cleanup();
    open({ website: cover({ theme: "blush" }) });
    expect(ratio(frames().desktop)).toBeCloseTo(7 / 6);
    expect(ratio(frames().phone)).toBeCloseTo(1);
  });

  it("says a fresh photo is already saved and that Cancel keeps it", () => {
    open({ fresh: true });
    expect(screen.getByText(/Your photo is already saved. Cancel keeps it/)).toBeInTheDocument();
    cleanup();
    open();
    expect(screen.queryByText(/already saved/)).not.toBeInTheDocument();
  });

  it("waits for the photo link, with nothing to adjust or save meanwhile", () => {
    open({ coverUrl: undefined });
    expect(screen.getByText(/Getting your photo/)).toBeInTheDocument();
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
    expect(saveButton()).toBeDisabled();
  });
});

describe("moving the photo", () => {
  it("nudges the focus by 1% with the arrow keys and by 5% with Shift, in both previews", async () => {
    const user = userEvent.setup();
    open();
    const { desktop, phone } = frames();
    desktop.focus();
    await user.keyboard("{ArrowRight}");
    expect(position(desktop)).toBe("51% 35%");
    expect(position(phone)).toBe("51% 35%");
    await user.keyboard("{Shift>}{ArrowUp}{/Shift}");
    expect(position(phone)).toBe("51% 30%");
    await user.keyboard("{ArrowLeft}{ArrowLeft}{ArrowDown}");
    expect(position(desktop)).toBe("49% 31%");
  });

  it("stops at 0 and 100", async () => {
    const user = userEvent.setup();
    open({ website: cover({ coverFocusX: 99.5, coverFocusY: 2 }) });
    frames().phone.focus();
    await user.keyboard("{Shift>}{ArrowRight}{ArrowUp}{/Shift}");
    expect(position(frames().phone)).toBe("100% 0%");
  });

  it("follows a drag: the photo moves with the pointer", () => {
    open();
    measureBoth();
    const { desktop, phone } = frames();
    // A tall photo in a wide frame has room only up and down. Dragging up shows more of the bottom.
    fireEvent.pointerDown(desktop, { pointerId: 1, clientX: 100, clientY: 200 });
    fireEvent.pointerMove(desktop, { pointerId: 1, clientX: 160, clientY: 164 });
    fireEvent.pointerUp(desktop, { pointerId: 1 });
    const [x, y] = position(desktop).split(" ");
    expect(x).toBe("50%");
    expect(parseFloat(y!)).toBeGreaterThan(35);
    expect(position(phone)).toBe(position(desktop));
  });

  it("ignores moves that were not started on the frame", () => {
    open();
    measureBoth();
    fireEvent.pointerMove(frames().desktop, { pointerId: 1, clientX: 10, clientY: 10 });
    expect(position(frames().desktop)).toBe("50% 35%");
  });

  it("zooms with a two-finger pinch and keeps the focus", () => {
    open();
    measureBoth();
    const { desktop } = frames();
    const touch = { pointerType: "touch", clientY: 180 };
    fireEvent.pointerDown(desktop, { pointerId: 1, clientX: 300, ...touch });
    fireEvent.pointerDown(desktop, { pointerId: 2, clientX: 340, ...touch });
    // Both fingers move apart around the same centre: three times as far.
    fireEvent.pointerMove(desktop, { pointerId: 1, clientX: 260, ...touch });
    fireEvent.pointerMove(desktop, { pointerId: 2, clientX: 380, ...touch });
    expect(photo(desktop).style.transform).toBe("scale(3)");
    fireEvent.pointerUp(desktop, { pointerId: 2, pointerType: "touch" });
    fireEvent.pointerUp(desktop, { pointerId: 1, pointerType: "touch" });
    expect(position(desktop)).toBe("50% 35%");
  });
});

describe("zooming", () => {
  it("changes with the buttons by 0.1 and stops at 1x and 3x", async () => {
    const user = userEvent.setup();
    open();
    const out = screen.getByRole("button", { name: "Zoom out" });
    const inn = screen.getByRole("button", { name: "Zoom in" });
    expect(out).toBeDisabled();
    await user.click(inn);
    expect(photo(frames().desktop).style.transform).toBe("scale(1.1)");
    expect(out).toBeEnabled();
    for (let i = 0; i < 25; i++) await user.click(inn);
    expect(photo(frames().phone).style.transform).toBe("scale(3)");
    expect(inn).toBeDisabled();
    await user.click(out);
    expect(photo(frames().phone).style.transform).toBe("scale(2.9)");
  });

  it("changes with the slider, within 1 to 3, keeping the focus point", () => {
    open({ website: cover({ coverFocusX: 20, coverFocusY: 70 }) });
    const slider = screen.getByLabelText("Zoom");
    fireEvent.change(slider, { target: { value: "2.25" } });
    const img = photo(frames().desktop);
    expect(img.style.transform).toBe("scale(2.25)");
    expect(img.style.transformOrigin).toBe("20% 70%");
    expect(slider).toHaveAttribute("aria-valuetext", "2.3x");
  });
});

describe("reset, cancel and save", () => {
  it("Reset goes back to the defaults, and Save stays off until something differs", async () => {
    const user = userEvent.setup();
    open({ website: cover({ coverFocusX: 10, coverFocusY: 90, coverZoom: 2 }) });
    expect(saveButton()).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Reset" }));
    expect(position(frames().desktop)).toBe("50% 35%");
    expect(photo(frames().desktop).style.transform).toBe("");
    expect(saveButton()).toBeEnabled();
  });

  it("Cancel and Escape close without saving anything", async () => {
    const api = fakeApi({});
    const user = userEvent.setup();
    const { onClose, onSaved } = open();
    frames().desktop.focus();
    await user.keyboard("{ArrowRight}");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onSaved).not.toHaveBeenCalled();
    expect(api.calls).toHaveLength(0);
  });

  it("is a modal dialog (the shared focus trap holds Tab and Escape closes it)", () => {
    open();
    expect(screen.getByRole("dialog")).toHaveAttribute("aria-modal", "true");
  });

  it("Save sends the file, the focus and the zoom once, then closes", async () => {
    const saved = cover({ coverFocusX: 52, coverFocusY: 35, coverZoom: 1.1 });
    const api = fakeApi({
      "PATCH /api/wedding/website/cover": () => json({ website: saved }),
    });
    const user = userEvent.setup();
    const { onClose, onSaved } = open();
    frames().desktop.focus();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    await user.click(screen.getByRole("button", { name: "Zoom in" }));
    await user.click(saveButton());
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved));
    expect(onClose).toHaveBeenCalled();
    expect(api.called("PATCH", "/api/wedding/website/cover")).toEqual([
      {
        method: "PATCH",
        url: "/api/wedding/website/cover",
        body: {
          fileId: FILE_ID,
          coverFocusX: 52,
          coverFocusY: 35,
          coverZoom: 1.1,
          coverFit: "fill",
        },
      },
    ]);
  });

  it("shows the server's reason and stays open when saving fails", async () => {
    fakeApi({
      "PATCH /api/wedding/website/cover": () =>
        failure("VALIDATION_FAILED", "No.", 400, {
          fileId: "That isn’t your current cover photo.",
        }),
    });
    const user = userEvent.setup();
    const { onClose, onSaved } = open();
    frames().desktop.focus();
    await user.keyboard("{ArrowDown}");
    await user.click(saveButton());
    expect(await screen.findByText("That isn’t your current cover photo.")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
    expect(saveButton()).toBeEnabled();
  });
});

describe("what screen readers hear", () => {
  it("announces a change once, after the user pauses, never for each step", async () => {
    const user = userEvent.setup();
    open();
    const live = screen.getByRole("status", { hidden: true });
    frames().desktop.focus();
    await user.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}");
    expect(live).toHaveTextContent("");
    await waitFor(() => expect(live).toHaveTextContent("Focus moved."), { timeout: 3000 });
    await user.click(screen.getByRole("button", { name: "Zoom in" }));
    await waitFor(() => expect(live).toHaveTextContent("Zoom 1.1x."), { timeout: 3000 });
  });
});

describe("repeated announcements", () => {
  it("changes the spoken text each time, so an identical message is read again", async () => {
    const user = userEvent.setup();
    open();
    const live = screen.getByRole("status", { hidden: true });
    frames().desktop.focus();
    await user.keyboard("{ArrowRight}");
    await waitFor(() => expect(live.textContent).toMatch(/^Focus moved\./), { timeout: 3000 });
    const first = live.textContent;
    await user.keyboard("{ArrowRight}");
    await waitFor(() => expect(live.textContent).not.toBe(first), { timeout: 3000 });
    expect(live.textContent!.replace("\u200b", "")).toBe("Focus moved.");
  });
});

describe("showing the whole photo (fit)", () => {
  const radio = (name: string) => screen.getByRole("radio", { name });
  const photoOf = (frame: HTMLElement) => frame.querySelector("[data-cover-photo]") as HTMLElement;
  const live = () => screen.getByRole("status", { hidden: true });

  it("has a labelled two-option radio group, Fill the frame first and chosen", () => {
    open();
    const group = screen.getByRole("radiogroup", { name: "How the photo is shown" });
    const options = within(group).getAllByRole("radio");
    expect(options.map((o) => o.closest("label")?.textContent)).toEqual([
      "Fill the frame",
      "Fit the whole photo",
    ]);
    expect(radio("Fill the frame")).toBeChecked();
    expect(radio("Fit the whole photo")).not.toBeChecked();
    expect(screen.getByText(ADJUST_HINT)).toBeInTheDocument();
  });

  it("opens in fit when the site is saved that way", () => {
    open({ website: cover({ coverFit: "fit" }) });
    expect(radio("Fit the whole photo")).toBeChecked();
    expect(screen.getByText(FIT_HINT)).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();
  });

  it("is reachable and changeable from the keyboard", async () => {
    const user = userEvent.setup();
    open();
    radio("Fill the frame").focus();
    await user.keyboard("{ArrowRight}");
    expect(radio("Fit the whole photo")).toBeChecked();
    expect(radio("Fit the whole photo")).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(radio("Fill the frame")).toBeChecked();
  });

  it("shows the whole photo in both previews through the shared component", async () => {
    const user = userEvent.setup();
    open({ website: cover({ coverFocusX: 30, coverZoom: 2 }) });
    await user.click(radio("Fit the whole photo"));
    for (const frame of [frames().desktop, frames().phone]) {
      expect(frame.querySelector("[data-cover-fit='fit']")).toBeTruthy();
      expect(frame.querySelector("[data-cover-frame]")).toBeTruthy();
      const img = photoOf(frame);
      expect(img).toHaveAttribute("src", URL_);
      expect(img).not.toHaveClass("object-cover");
      expect(img).toHaveClass("object-scale-down");
      expect(img.style.transform).toBe("");
      expect(frame.querySelector("[data-cover-backdrop]")).toBeNull();
      expect(frame.querySelector("[data-fit-hero]")).toBeTruthy();
      expect(frame.innerHTML).not.toMatch(/blur|scale-125/);
    }
    expect(screen.getByText(FIT_HINT)).toBeInTheDocument();
    expect(FIT_HINT).toBe("The whole photo is shown, with no empty bars.");
  });

  it("turns off dragging, keys and zoom, and hides the zoom", async () => {
    const user = userEvent.setup();
    open();
    await user.click(radio("Fit the whole photo"));
    for (const frame of Object.values(frames())) {
      expect(frame).not.toHaveAttribute("tabindex");
      expect(frame.style.touchAction).toBe("");
      expect(frame).toHaveAccessibleName(/The whole photo is shown/);
    }
    measureBoth();
    const { desktop } = frames();
    fireEvent.pointerDown(desktop, { pointerId: 1, clientX: 100, clientY: 200 });
    fireEvent.pointerMove(desktop, { pointerId: 1, clientX: 160, clientY: 100 });
    fireEvent.pointerUp(desktop, { pointerId: 1 });
    fireEvent.keyDown(desktop, { key: "ArrowRight" });
    expect(live()).toHaveTextContent("Showing the whole photo");
    const zoom = screen.getByLabelText("Zoom", { selector: "input", exact: true });
    expect(zoom).toBeDisabled();
    expect(zoom.closest("[hidden]")).not.toBeNull();
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Zoom in" })).not.toBeInTheDocument();
    // Back in fill nothing moved while it was off.
    await user.click(radio("Fill the frame"));
    expect(position(desktop)).toBe("50% 35%");
  });

  it("keeps the fill settings when switching to fit and back", async () => {
    const user = userEvent.setup();
    open({ website: cover({ coverFocusX: 20, coverFocusY: 70, coverZoom: 2 }) });
    await user.click(radio("Fit the whole photo"));
    await user.click(radio("Fill the frame"));
    const img = photo(frames().desktop);
    expect(img.style.objectPosition).toBe("20% 70%");
    expect(img.style.transform).toBe("scale(2)");
    expect(screen.getByLabelText("Zoom")).toHaveValue("2");
    // Back where it started: nothing to save.
    expect(saveButton()).toBeDisabled();
  });

  it("Save sends fit together with the kept fill numbers", async () => {
    const saved = cover({ coverFit: "fit", coverFocusX: 20, coverFocusY: 70, coverZoom: 2 });
    const api = fakeApi({ "PATCH /api/wedding/website/cover": () => json({ website: saved }) });
    const user = userEvent.setup();
    const { onSaved } = open({
      website: cover({ coverFocusX: 20, coverFocusY: 70, coverZoom: 2 }),
    });
    await user.click(radio("Fit the whole photo"));
    expect(saveButton()).toBeEnabled();
    await user.click(saveButton());
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved));
    expect(api.called("PATCH", "/api/wedding/website/cover")[0]!.body).toEqual({
      fileId: FILE_ID,
      coverFocusX: 20,
      coverFocusY: 70,
      coverZoom: 2,
      coverFit: "fit",
    });
  });

  it("announces each switch once, and never the same text twice in a row", async () => {
    const user = userEvent.setup();
    open();
    await user.click(radio("Fit the whole photo"));
    expect(live().textContent!.replace("\u200b", "")).toBe("Showing the whole photo");
    const first = live().textContent;
    await user.click(radio("Fill the frame"));
    expect(live().textContent!.replace("\u200b", "")).toBe("Filling the frame");
    expect(live().textContent).not.toBe(first);
    await user.click(radio("Fit the whole photo"));
    expect(live().textContent!.replace("\u200b", "")).toBe("Showing the whole photo");
    // Clicking the option that is already chosen says nothing new.
    const again = live().textContent;
    await user.click(radio("Fit the whole photo"));
    expect(live().textContent).toBe(again);
  });

  it("a pending drag message never replaces the mode message", async () => {
    const user = userEvent.setup();
    open();
    frames().desktop.focus();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    await user.click(radio("Fit the whole photo"));
    await new Promise((r) => setTimeout(r, 1000));
    expect(live().textContent!.replace("​", "")).toBe("Showing the whole photo");
  });

  it("Reset in fit announces only the mode change", async () => {
    const user = userEvent.setup();
    open({ website: cover({ coverFit: "fit", coverFocusX: 10, coverZoom: 2 }) });
    await user.click(screen.getByRole("button", { name: "Reset" }));
    await new Promise((r) => setTimeout(r, 1000));
    expect(live().textContent!.replace("​", "")).toBe("Filling the frame");
  });

  it("Reset goes back to fill with the default framing", async () => {
    const user = userEvent.setup();
    open({ website: cover({ coverFit: "fit", coverFocusX: 10, coverZoom: 2 }) });
    await user.click(screen.getByRole("button", { name: "Reset" }));
    expect(radio("Fill the frame")).toBeChecked();
    expect(position(frames().desktop)).toBe("50% 35%");
  });
});
