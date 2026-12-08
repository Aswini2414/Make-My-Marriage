// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RefreshAfterBack } from "@/components/dashboard/RefreshAfterBack";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => {
  const router = { refresh };
  return { useRouter: () => router };
});

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const back = () => window.dispatchEvent(new PopStateEvent("popstate"));
function open() {
  const page = render(
    <StrictMode>
      <RefreshAfterBack />
    </StrictMode>,
  );
  vi.runAllTimers();
  return page;
}

describe("the dashboard after Back", () => {
  it("is read again once after Back, and never otherwise", () => {
    open().unmount();
    expect(refresh).not.toHaveBeenCalled();
    back();
    open().unmount();
    expect(refresh).toHaveBeenCalledTimes(1);
    // A refresh can mount the page again: that must not start a loop.
    open();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("still notices when the cached page appears before the Back is recorded", () => {
    refresh.mockClear();
    render(<RefreshAfterBack />);
    back();
    vi.runAllTimers();
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
