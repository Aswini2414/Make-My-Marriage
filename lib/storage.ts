import "server-only";
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectVersionsCommand,
  PutObjectCommand,
  S3Client,
  type S3ClientConfig,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { storageEnv, storageKeyPrefix } from "@/lib/env";
import { ApiError } from "@/lib/errors";

// S3-compatible private storage (Backblaze B2). The bucket is private: every upload and view
// goes through a short-lived signed URL. Keys look like
// <prefix>/weddings/<weddingId>/<area>/<id>.<ext> (see objectKey in lib/env.ts), and every
// function here refuses a key outside <prefix>/weddings/, so a mistake cannot reach other data.
// Nothing here logs a key, a URL or a setting.

export const UPLOAD_URL_TTL_SECONDS = 5 * 60;
export const DOWNLOAD_URL_TTL_SECONDS = 10 * 60;

let client: S3Client | undefined;

/** The client settings. Pure, so a test can check them without a request. */
export function clientConfig(env = storageEnv()): S3ClientConfig {
  return {
    region: env.B2_REGION,
    endpoint: env.B2_ENDPOINT,
    // Backblaze needs the bucket in the path, not in the host name.
    forcePathStyle: true,
    credentials: {
      accessKeyId: env.B2_APPLICATION_KEY_ID,
      secretAccessKey: env.B2_APPLICATION_KEY,
    },
    // Newer AWS SDK versions add CRC32 checksum headers to every request by default.
    // Presigned PUT uploads from a browser cannot carry them, so only send checksums when an
    // operation strictly requires one.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  };
}

/** Whether the B2 settings are all present and valid. Never throws and never reveals a value. */
export function storageConfigured(): boolean {
  try {
    storageEnv();
    return true;
  } catch {
    return false;
  }
}

function s3() {
  return (client ??= new S3Client(clientConfig()));
}

const bucket = () => storageEnv().B2_BUCKET_NAME;

function assertKey(key: string) {
  if (
    !key.startsWith(`${storageKeyPrefix()}/weddings/`) ||
    key.includes("..") ||
    key.includes("\\")
  ) {
    throw new Error("Storage key is outside this environment's weddings area.");
  }
}

/**
 * Runs a storage call. Any failure becomes STORAGE_UNAVAILABLE with a fixed message. Only the
 * error's name and HTTP status are logged: never the endpoint, bucket, key, URL or SDK message.
 */
async function guarded<T>(what: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ApiError) throw err;
    const e = err as { name?: string; $metadata?: { httpStatusCode?: number } };
    console.error(`[storage] ${what} failed`, e.name ?? "Error", e.$metadata?.httpStatusCode ?? "");
    throw new ApiError("STORAGE_UNAVAILABLE");
  }
}

/** A URL the browser can PUT the file to (5 minutes), and the headers it must send. */
export function createUploadUrl(key: string, contentType: string) {
  assertKey(key);
  return guarded("upload url", async () => ({
    url: await getSignedUrl(
      s3(),
      new PutObjectCommand({ Bucket: bucket(), Key: key, ContentType: contentType }),
      // Sign the content type too, so storage refuses a PUT with a different one.
      { expiresIn: UPLOAD_URL_TTL_SECONDS, signableHeaders: new Set(["content-type"]) },
    ),
    headers: { "Content-Type": contentType },
  }));
}

/**
 * A URL for viewing a private object (10 minutes unless a shorter time is asked for). With
 * `downloadName` the browser saves it under that name instead of showing it.
 */
export function createDownloadUrl(
  key: string,
  ttlSeconds = DOWNLOAD_URL_TTL_SECONDS,
  downloadName?: string,
) {
  assertKey(key);
  // Plain letters, digits, dots and dashes only, so the header can't be broken out of.
  const name = downloadName?.replace(/[^A-Za-z0-9._-]+/g, "-");
  return guarded("download url", () =>
    getSignedUrl(
      s3(),
      new GetObjectCommand({
        Bucket: bucket(),
        Key: key,
        ...(name ? { ResponseContentDisposition: `attachment; filename="${name}"` } : {}),
      }),
      {
        expiresIn: ttlSeconds,
      },
    ),
  );
}

/**
 * The object's bytes, or null if it doesn't exist. Only for small files the server itself sends
 * on (the website's cover photo, at most 5 MB): every other file is viewed through a signed link.
 */
export function getObjectBytes(key: string): Promise<Uint8Array | null> {
  assertKey(key);
  return guarded("read", async () => {
    try {
      const res = await s3().send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
      return res.Body ? await res.Body.transformToByteArray() : null;
    } catch (err) {
      const e = err as { name?: string };
      if (e.name === "NotFound" || e.name === "NoSuchKey") return null;
      throw err;
    }
  });
}

/**
 * The first bytes of an object (`from` to `to`, both included), or null if it doesn't exist. For
 * checking a file's signature without reading the whole file.
 */
export function getObjectRange(key: string, from: number, to: number): Promise<Uint8Array | null> {
  assertKey(key);
  return guarded("read range", async () => {
    try {
      const res = await s3().send(
        new GetObjectCommand({ Bucket: bucket(), Key: key, Range: `bytes=${from}-${to}` }),
      );
      return res.Body ? await res.Body.transformToByteArray() : null;
    } catch (err) {
      const e = err as { name?: string };
      if (e.name === "NotFound" || e.name === "NoSuchKey") return null;
      throw err;
    }
  });
}

/** The object's size and content type, or null if it doesn't exist. */
export function headObject(key: string): Promise<{ size: number; contentType: string } | null> {
  assertKey(key);
  return guarded("head", async () => {
    try {
      const head = await s3().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
      return { size: head.ContentLength ?? 0, contentType: head.ContentType ?? "" };
    } catch (err) {
      const e = err as { name?: string; $metadata?: { httpStatusCode?: number } };
      // A missing bucket is a failure, not a missing object.
      if (e.name === "NotFound" || e.name === "NoSuchKey") return null;
      throw err;
    }
  });
}

/** Deletes one object for good. Deleting one that is already gone is not an error. */
export function deleteObject(key: string) {
  assertKey(key);
  return guarded("delete", async () => {
    await deleteVersions(key, (found) => found === key);
  });
}

/** Deletes every object under a prefix, such as weddingKeyPrefix(weddingId). Returns how many. */
export function deletePrefix(prefix: string): Promise<number> {
  // Never a whole environment or the whole bucket: at least <prefix>/weddings/<id>/.
  if (
    !prefix.startsWith(`${storageKeyPrefix()}/weddings/`) ||
    !prefix.endsWith("/") ||
    prefix.split("/").length < 4 ||
    prefix.includes("..")
  ) {
    throw new Error("Storage prefix must be one wedding's folder.");
  }
  return guarded("delete folder", () => deleteVersions(prefix, () => true));
}

/**
 * Backblaze keeps old versions, and a delete by name alone only hides the file: the photo would
 * stay in the bucket. So every version (and hide marker) is deleted by its version id. Returns the
 * number of different objects removed.
 */
async function deleteVersions(prefix: string, wanted: (key: string) => boolean) {
  const removed = new Set<string>();
  let KeyMarker: string | undefined;
  let VersionIdMarker: string | undefined;
  do {
    const page = await s3().send(
      new ListObjectVersionsCommand({
        Bucket: bucket(),
        Prefix: prefix,
        KeyMarker,
        VersionIdMarker,
      }),
    );
    const found = [...(page.Versions ?? []), ...(page.DeleteMarkers ?? [])].flatMap((v) =>
      v.Key && wanted(v.Key) ? [{ Key: v.Key, VersionId: v.VersionId }] : [],
    );
    if (found.length > 0) {
      await deleteBatch(found);
      for (const v of found) removed.add(v.Key);
    }
    KeyMarker = page.IsTruncated ? page.NextKeyMarker : undefined;
    VersionIdMarker = page.IsTruncated ? page.NextVersionIdMarker : undefined;
  } while (KeyMarker);
  return removed.size;
}

/** At most 1,000 at a time, which is also the size of one listing page. */
async function deleteBatch(objects: { Key: string; VersionId?: string }[]) {
  for (let at = 0; at < objects.length; at += 1000) {
    const result = await s3().send(
      new DeleteObjectsCommand({
        Bucket: bucket(),
        Delete: { Objects: objects.slice(at, at + 1000), Quiet: true },
      }),
    );
    // DeleteObjects answers 200 even when single keys fail; those are listed in Errors.
    if (result.Errors && result.Errors.length > 0) {
      throw Object.assign(new Error("Some objects were not deleted."), {
        name: result.Errors[0]?.Code ?? "DeleteFailed",
      });
    }
  }
}
