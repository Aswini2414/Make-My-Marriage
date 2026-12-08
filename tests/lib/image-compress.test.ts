import { afterEach, describe, expect, it, vi } from "vitest";
import {
  browserTools,
  compressImage,
  fitWithin,
  HARD_LIMIT_BYTES,
  ImageError,
  type ImageTools,
  QUALITIES,
  TARGET_BYTES,
  UNREADABLE_MESSAGE,
} from "@/lib/image-compress";

afterEach(() => vi.unstubAllGlobals());

const photo = new Blob(["x"]);
const blob = (size: number) => ({ size, type: "image/jpeg" }) as Blob;

function tools(width: number, height: number, sizes: number[]) {
  const close = vi.fn();
  const encode = vi.fn(async () => blob(sizes[encode.mock.calls.length - 1] ?? sizes.at(-1)!));
  const t: ImageTools = { decode: async () => ({ width, height, close }), encode };
  return { t, encode, close };
}

describe("fitWithin", () => {
  it("caps the long edge at 1600 and keeps the shape, either way up", () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3000, 4000)).toEqual({ width: 1200, height: 1600 });
  });
  it("never enlarges, and never returns a zero side", () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(100_000, 10)).toEqual({ width: 1600, height: 1 });
  });
});

describe("compressImage", () => {
  it("draws at the capped size and stops at the first quality that is small enough", async () => {
    const { t, encode, close } = tools(4032, 3024, [TARGET_BYTES]);
    const out = await compressImage(photo, t);
    expect(out.size).toBe(TARGET_BYTES);
    expect(encode).toHaveBeenCalledTimes(1);
    expect(encode).toHaveBeenCalledWith(expect.anything(), 1600, 1200, 0.8);
    expect(close).toHaveBeenCalled();
  });

  it("steps the quality down while the result is over 500 KB", async () => {
    const { t, encode } = tools(2000, 2000, [900_000, 700_000, 400_000]);
    expect((await compressImage(photo, t)).size).toBe(400_000);
    expect(encode.mock.calls.map((c) => (c as unknown[])[3])).toEqual([...QUALITIES]);
  });

  it("accepts the smallest try if it is over the target but under 5 MB", async () => {
    const { t } = tools(2000, 2000, [900_000]);
    expect((await compressImage(photo, t)).size).toBe(900_000);
  });

  it("refuses a result over the server's 5 MB limit", async () => {
    const { t } = tools(2000, 2000, [HARD_LIMIT_BYTES + 1]);
    await expect(compressImage(photo, t)).rejects.toMatchObject({ kind: "too-large" });
  });

  it.each([
    ["cannot be decoded", { decode: () => Promise.reject(new Error("HEIC")), encode: vi.fn() }],
    ["has no size", { decode: async () => ({ width: 0, height: 0 }), encode: vi.fn() }],
    [
      "cannot be redrawn",
      {
        decode: async () => ({ width: 10, height: 10 }),
        encode: () => Promise.reject(new Error()),
      },
    ],
  ])("says it couldn't read a photo that %s", async (_n, t) => {
    const caught = await compressImage(photo, t as ImageTools).catch((e: unknown) => e);
    expect(caught).toBeInstanceOf(ImageError);
    expect((caught as ImageError).message).toBe(UNREADABLE_MESSAGE);
  });

  it("asks the browser to apply the camera's orientation", async () => {
    const decode = vi.fn(async () => ({ width: 1, height: 1 }));
    vi.stubGlobal("createImageBitmap", decode);
    await browserTools.decode(photo);
    expect(decode).toHaveBeenCalledWith(photo, { imageOrientation: "from-image" });
  });
});
