// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider, useToast } from "@/components/ui/Toast";

function Pusher() {
  const toast = useToast();
  return (
    <>
      <button onClick={() => toast("First")}>one</button>
      <button onClick={() => toast("Second")}>two</button>
    </>
  );
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("toasts", () => {
  it("disappear 3 seconds after they appear, even when another toast arrives later", () => {
    render(
      <ToastProvider>
        <Pusher />
      </ToastProvider>,
    );
    act(() => screen.getByText("one").click());
    expect(screen.getByText("First")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    act(() => screen.getByText("two").click());
    act(() => {
      vi.advanceTimersByTime(1100);
    });
    // The first one's 3 seconds are over; the second one's are not.
    expect(screen.queryByText("First")).not.toBeInTheDocument();
    expect(screen.getByText("Second")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.queryByText("Second")).not.toBeInTheDocument();
  });
});
