import { S3Client } from "@aws-sdk/client-s3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetStorageConfig } from "@/lib/env";
import { ApiError } from "@/lib/errors";
import {
  clientConfig,
  createDownloadUrl,
  createUploadUrl,
  deleteObject,
  deletePrefix,
  headObject,
} from "@/lib/storage";

// Secret-looking sentinels: if one ever shows in an error, a log or a URL, a test fails.
const BUCKET = "SENTINEL-bucket-name";
const HOST = "s3.sentinel-region.example-b2.test";
const KEY_ID = "SENTINEL-key-id-0001";
const KEY = "SENTINEL-secret-key-0002";
const PREFIX_KEY = "local/weddings/w1/receipts/f1.jpg";

beforeEach(() => {
  vi.stubEnv("B2_BUCKET_NAME", BUCKET);
  vi.stubEnv("B2_REGION", "sentinel-region");
  vi.stubEnv("B2_ENDPOINT", `https://${HOST}`);
  vi.stubEnv("B2_APPLICATION_KEY_ID", KEY_ID);
  vi.stubEnv("B2_APPLICATION_KEY", KEY);
  vi.stubEnv("STORAGE_KEY_PREFIX", "");
  resetStorageConfig();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  resetStorageConfig();
});

const sdkError = (name: string, status?: number) =>
  Object.assign(new Error(`${name} at https://${HOST}/${BUCKET}/${PREFIX_KEY} key ${KEY}`), {
    name,
    $metadata: { httpStatusCode: status },
  });

describe("client settings", () => {
  it("uses path-style URLs and sends checksums only when required", () => {
    const c = clientConfig();
    expect(c.forcePathStyle).toBe(true);
    expect(c.requestChecksumCalculation).toBe("WHEN_REQUIRED");
    expect(c.responseChecksumValidation).toBe("WHEN_REQUIRED");
    expect(c.endpoint).toBe(`https://${HOST}`);
  });
});

describe("signed URLs (made locally, no network)", () => {
  it("an upload link lasts 5 minutes, signs the content type and holds no secret", async () => {
    const { url, headers } = await createUploadUrl(PREFIX_KEY, "image/jpeg");
    const u = new URL(url);
    expect(u.searchParams.get("X-Amz-Expires")).toBe("300");
    expect(u.searchParams.get("X-Amz-SignedHeaders")).toContain("content-type");
    expect(u.pathname).toBe(`/${BUCKET}/${PREFIX_KEY}`);
    expect(headers).toEqual({ "Content-Type": "image/jpeg" });
    expect(url).not.toContain(KEY);
  });

  it("a download link lasts 10 minutes", async () => {
    const url = await createDownloadUrl(PREFIX_KEY);
    expect(new URL(url).searchParams.get("X-Amz-Expires")).toBe("600");
    expect(url).not.toContain(KEY);
  });

  it.each([
    "other/weddings/w1/receipts/f.jpg",
    "local/other/f.jpg",
    "local/weddings/../secret",
    "local/weddings/w1\\x",
    "",
  ])("refuses the key %j", (key) => {
    expect(() => createDownloadUrl(key)).toThrow();
    expect(() => deleteObject(key)).toThrow();
    expect(() => headObject(key)).toThrow();
  });

  it("refuses a delete of anything but one wedding's folder", () => {
    for (const p of ["local/weddings/", "local/", "", "local/weddings/w1", "local/weddings/../"]) {
      expect(() => deletePrefix(p), p).toThrow();
    }
  });
});

/** Answers each storage call in turn, and records what was asked. No network. */
function sends(...answers: object[]) {
  const send = vi.spyOn(S3Client.prototype, "send") as unknown as ReturnType<typeof vi.fn>;
  for (const answer of answers) send.mockResolvedValueOnce(answer);
  return () => send.mock.calls.map(([command]) => (command as { input: unknown }).input);
}

describe("deleting removes every stored version, not just the latest", () => {
  const version = (Key: string, VersionId: string) => ({ Key, VersionId });

  it("one object: old versions and hide markers too, and nothing with a longer name", async () => {
    const asked = sends(
      {
        Versions: [version(PREFIX_KEY, "v1"), version(`${PREFIX_KEY}x`, "other")],
        DeleteMarkers: [version(PREFIX_KEY, "m1")],
      },
      {},
    );
    await deleteObject(PREFIX_KEY);
    expect(asked()[1]).toMatchObject({
      Delete: { Objects: [version(PREFIX_KEY, "v1"), version(PREFIX_KEY, "m1")] },
    });
  });

  it("an object that is already gone needs no delete", async () => {
    const asked = sends({});
    await deleteObject(PREFIX_KEY);
    expect(asked()).toHaveLength(1);
  });

  it("a folder: follows every page and counts the objects", async () => {
    const folder = "local/weddings/w1/";
    const asked = sends(
      {
        Versions: [version(PREFIX_KEY, "v1"), version(PREFIX_KEY, "v2")],
        IsTruncated: true,
        NextKeyMarker: PREFIX_KEY,
        NextVersionIdMarker: "v2",
      },
      {},
      { DeleteMarkers: [version(`${folder}receipts/f2.jpg`, "m2")] },
      {},
    );
    expect(await deletePrefix(folder)).toBe(2);
    expect(asked()[2]).toMatchObject({ KeyMarker: PREFIX_KEY, VersionIdMarker: "v2" });
    expect(asked()).toHaveLength(4);
  });
});

describe("headObject", () => {
  it("returns size and type, or null when the object is not there", async () => {
    const send = vi.spyOn(S3Client.prototype, "send") as unknown as ReturnType<typeof vi.fn>;
    send.mockResolvedValueOnce({ ContentLength: 12, ContentType: "image/png" });
    expect(await headObject(PREFIX_KEY)).toEqual({ size: 12, contentType: "image/png" });
    send.mockRejectedValueOnce(sdkError("NotFound", 404));
    expect(await headObject(PREFIX_KEY)).toBeNull();
  });
});

describe("failures become one safe error", () => {
  const cases: [string, unknown][] = [
    ["access denied", sdkError("AccessDenied", 403)],
    ["bad key", sdkError("InvalidAccessKeyId", 403)],
    ["missing bucket", sdkError("NoSuchBucket", 404)],
    ["timeout", sdkError("TimeoutError")],
    ["network", sdkError("TypeError")],
    ["anything else", new Error(`boom ${KEY} ${BUCKET}`)],
  ];

  it.each(cases)("%s: fixed code and message, nothing secret, a short log", async (_n, err) => {
    vi.spyOn(S3Client.prototype, "send").mockRejectedValue(err as never);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const call of [() => headObject(PREFIX_KEY), () => deleteObject(PREFIX_KEY)]) {
      const caught = await call().catch((e: unknown) => e);
      expect(caught).toBeInstanceOf(ApiError);
      const api = caught as ApiError;
      expect(api.code).toBe("STORAGE_UNAVAILABLE");
      expect(api.status).toBe(503);
      for (const secret of [BUCKET, HOST, KEY, KEY_ID, PREFIX_KEY]) {
        expect(api.message).not.toContain(secret);
      }
    }
    const logged = JSON.stringify(log.mock.calls);
    for (const secret of [BUCKET, HOST, KEY, KEY_ID, PREFIX_KEY, "boom"]) {
      expect(logged).not.toContain(secret);
    }
  });

  it("a delete that reports a per-object failure counts as a failure", async () => {
    sends(
      { Versions: [{ Key: PREFIX_KEY, VersionId: "v1" }] },
      { Errors: [{ Code: "AccessDenied", Key: PREFIX_KEY }] },
    );
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(deleteObject(PREFIX_KEY)).rejects.toMatchObject({ code: "STORAGE_UNAVAILABLE" });
  });

  it("missing B2 settings give the same safe error and name no value", async () => {
    vi.stubEnv("B2_BUCKET_NAME", "");
    resetStorageConfig();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const caught = await headObject(PREFIX_KEY).catch((e: unknown) => e);
    expect((caught as ApiError).code).toBe("STORAGE_UNAVAILABLE");
  });
});
