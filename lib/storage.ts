import "server-only";
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
  type S3ClientConfig,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { storageEnv, storageKeyPrefix } from "@/lib/env";

// S3-compatible private storage (Backblaze B2). The bucket is private: every upload and view
// goes through a short-lived signed URL. Keys look like
// <prefix>/weddings/<weddingId>/<area>/<id>.<ext> (see objectKey in lib/env.ts), and every
// function here refuses a key outside <prefix>/weddings/, so a mistake cannot reach other data.
// Nothing here logs a key, a URL or a setting.

export const UPLOAD_URL_TTL_SECONDS = 10 * 60;
export const VIEW_URL_TTL_SECONDS = 60 * 60;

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

/** A URL the browser can PUT the file to, with the same Content-Type. */
export function signedUploadUrl(key: string, contentType: string) {
  assertKey(key);
  return getSignedUrl(
    s3(),
    new PutObjectCommand({ Bucket: bucket(), Key: key, ContentType: contentType }),
    {
      expiresIn: UPLOAD_URL_TTL_SECONDS,
    },
  );
}

/** A URL for viewing a private object, valid for 1 hour. */
export function signedViewUrl(key: string) {
  assertKey(key);
  return getSignedUrl(s3(), new GetObjectCommand({ Bucket: bucket(), Key: key }), {
    expiresIn: VIEW_URL_TTL_SECONDS,
  });
}

/** The object's size in bytes, or null if it doesn't exist. */
export async function objectSize(key: string): Promise<number | null> {
  assertKey(key);
  try {
    const head = await s3().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
    return head.ContentLength ?? 0;
  } catch (err) {
    if ((err as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404)
      return null;
    throw err;
  }
}

/** Deletes one object. */
export function deleteObject(key: string) {
  assertKey(key);
  return deleteKeys([key]);
}

/** Deletes every object under a prefix, such as weddingKeyPrefix(weddingId). */
export async function deletePrefix(prefix: string): Promise<number> {
  // Never a whole environment or the whole bucket: at least <prefix>/weddings/<id>/.
  if (
    !prefix.startsWith(`${storageKeyPrefix()}/weddings/`) ||
    !prefix.endsWith("/") ||
    prefix.split("/").length < 4 ||
    prefix.includes("..")
  ) {
    throw new Error("Storage prefix must be one wedding's folder.");
  }
  let deleted = 0;
  let token: string | undefined;
  do {
    const page = await s3().send(
      new ListObjectsV2Command({ Bucket: bucket(), Prefix: prefix, ContinuationToken: token }),
    );
    const keys = (page.Contents ?? []).flatMap((o) => (o.Key ? [o.Key] : []));
    if (keys.length > 0) {
      await deleteKeys(keys);
      deleted += keys.length;
    }
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
  return deleted;
}

async function deleteKeys(keys: string[]) {
  await s3().send(
    new DeleteObjectsCommand({
      Bucket: bucket(),
      Delete: { Objects: keys.map((Key) => ({ Key })), Quiet: true },
    }),
  );
}
