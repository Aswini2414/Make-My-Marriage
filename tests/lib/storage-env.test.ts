import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  objectKey,
  resetStorageConfig,
  storageEnv,
  storageKeyPrefix,
  weddingKeyPrefix,
} from "@/lib/env";
import { clientConfig } from "@/lib/storage";

// Secret-looking sentinels: if one ever shows up in an error message, a test fails.
const KEY_ID = "SENTINEL-key-id-0001";
const KEY = "SENTINEL-secret-key-0002";
const NAMES = [
  "B2_BUCKET_NAME",
  "B2_REGION",
  "B2_ENDPOINT",
  "B2_APPLICATION_KEY_ID",
  "B2_APPLICATION_KEY",
  "STORAGE_KEY_PREFIX",
] as const;

const valid: Record<string, string> = {
  B2_BUCKET_NAME: "test-bucket",
  B2_REGION: "us-east-005",
  B2_ENDPOINT: "https://s3.us-east-005.backblazeb2.com",
  B2_APPLICATION_KEY_ID: KEY_ID,
  B2_APPLICATION_KEY: KEY,
};

function setAll(over: Record<string, string> = {}) {
  for (const [k, v] of Object.entries({ ...valid, ...over })) vi.stubEnv(k, v);
}

beforeEach(() => {
  for (const n of NAMES) vi.stubEnv(n, "");
  for (const n of NAMES) delete process.env[n];
  resetStorageConfig();
});
afterEach(() => {
  vi.unstubAllEnvs();
  resetStorageConfig();
});

describe("storage settings are needed only by the files area", () => {
  it("other settings work with no B2 variable set", async () => {
    const { appUrl } = await import("@/lib/env");
    expect(appUrl()).toBeTruthy();
  });

  it.each(NAMES.filter((n) => n.startsWith("B2_")))("names %s when it is missing", (name) => {
    setAll();
    vi.stubEnv(name, "");
    delete process.env[name];
    expect(() => storageEnv()).toThrow(new RegExp(name));
  });

  it("names every missing variable and prints no value", () => {
    vi.stubEnv("B2_APPLICATION_KEY", KEY);
    let message = "";
    try {
      storageEnv();
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toMatch(/B2_BUCKET_NAME/);
    expect(message).toMatch(/B2_ENDPOINT/);
    expect(message).not.toContain(KEY);
  });

  it("never prints a supplied value, even an invalid one", () => {
    setAll({ B2_ENDPOINT: `http://${KEY_ID}.example.com`, B2_REGION: "" });
    let message = "";
    try {
      storageEnv();
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toMatch(/B2_ENDPOINT/);
    for (const secret of [KEY_ID, KEY, "test-bucket"]) expect(message).not.toContain(secret);
  });

  it("returns the settings when all five are set, and caches them", () => {
    setAll();
    const first = storageEnv();
    expect(first.B2_BUCKET_NAME).toBe("test-bucket");
    vi.stubEnv("B2_BUCKET_NAME", "changed");
    expect(storageEnv()).toBe(first);
  });
});

describe("object key prefix", () => {
  it("is local when not in production", () => {
    vi.stubEnv("NODE_ENV", "test");
    expect(storageKeyPrefix()).toBe("local");
    vi.stubEnv("NODE_ENV", "development");
    expect(storageKeyPrefix()).toBe("local");
  });

  it("is prod in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(storageKeyPrefix()).toBe("prod");
  });

  it("an explicit STORAGE_KEY_PREFIX wins in both", () => {
    vi.stubEnv("STORAGE_KEY_PREFIX", "staging");
    vi.stubEnv("NODE_ENV", "production");
    expect(storageKeyPrefix()).toBe("staging");
    vi.stubEnv("NODE_ENV", "test");
    expect(storageKeyPrefix()).toBe("staging");
  });

  it("rejects a prefix that could climb or nest, naming the variable only", () => {
    for (const bad of ["a/b", "..", "a b", "x".repeat(33)]) {
      vi.stubEnv("STORAGE_KEY_PREFIX", bad);
      expect(() => storageKeyPrefix()).toThrow(/STORAGE_KEY_PREFIX/);
    }
  });

  it("builds <prefix>/weddings/<weddingId>/<area>/<id>.<ext>", () => {
    vi.stubEnv("NODE_ENV", "test");
    const id = "64b7f0c2a1d3e4f5a6b7c8d9";
    expect(weddingKeyPrefix(id)).toBe(`local/weddings/${id}/`);
    expect(objectKey(id, "receipts", "abc-123", "webp")).toBe(
      `local/weddings/${id}/receipts/abc-123.webp`,
    );
  });

  it("refuses path tricks in any part", () => {
    expect(() => weddingKeyPrefix("../other")).toThrow();
    expect(() => objectKey("w1", "a/b", "x", "jpg")).toThrow();
    expect(() => objectKey("w1", "photos", "..", "jpg")).toThrow();
    expect(() => objectKey("w1", "photos", "x", "j/pg")).toThrow();
  });
});

describe("storage client settings (no request is made)", () => {
  it("points at the B2 variables with path-style URLs and checksums only when required", () => {
    setAll();
    const c = clientConfig();
    expect(c.region).toBe("us-east-005");
    expect(c.endpoint).toBe("https://s3.us-east-005.backblazeb2.com");
    expect(c.forcePathStyle).toBe(true);
    expect(c.requestChecksumCalculation).toBe("WHEN_REQUIRED");
    expect(c.responseChecksumValidation).toBe("WHEN_REQUIRED");
  });
});
