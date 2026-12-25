import { afterEach, describe, expect, it, vi } from "vitest";
import gallery from "@/app/dev/themes/page";
import one from "@/app/dev/themes/[theme]/page";

// The theme gallery is for development only: in production it is not found, before anything else.
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("@/components/site/fonts", () => ({}));
vi.mock("@/components/site/WeddingSite", () => ({ WeddingSite: () => null }));

afterEach(() => vi.unstubAllEnvs());

describe("/dev/themes", () => {
  it("is not found in production, the gallery and a single theme alike", async () => {
    vi.stubEnv("NODE_ENV", "production");
    await expect(gallery({ searchParams: Promise.resolve({}) } as never)).rejects.toThrow(
      "NOT_FOUND",
    );
    await expect(
      one({
        params: Promise.resolve({ theme: "kalyanam" }),
        searchParams: Promise.resolve({}),
      } as never),
    ).rejects.toThrow("NOT_FOUND");
  });

  it("draws every theme in development, and an unknown theme is not found", async () => {
    const page = await gallery({ searchParams: Promise.resolve({}) } as never);
    const json = JSON.stringify(page);
    for (const theme of [
      "kalyanam",
      "jasmine",
      "studio",
      "blush",
      "gopuram",
      "mayuri",
      "pushpa",
      "grace",
      "linen",
    ]) {
      expect(json).toContain(`/dev/themes/${theme}?cover=fit-portrait`);
    }
    expect(json).toContain("fit-landscape");
    await expect(
      one({
        params: Promise.resolve({ theme: "nope" }),
        searchParams: Promise.resolve({}),
      } as never),
    ).rejects.toThrow("NOT_FOUND");
  });
});
