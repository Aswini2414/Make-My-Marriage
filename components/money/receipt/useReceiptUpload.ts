"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { postJson, type ApiFailure } from "@/lib/api-client";
import {
  type Compression,
  compressImage,
  ImageError,
  RECEIPT_COMPRESSION,
} from "@/lib/image-compress";

// One new receipt photo on its way to storage: shrink, ask for a link, PUT, confirm. Until the
// expense is saved with it (`keep`), the uploaded file belongs to nobody, so leaving the panel,
// choosing another photo or removing it deletes it. The server's cleanup is the safety net.
//
// A file is deleted from here only once its bytes have fully arrived (or were never sent). While a
// PUT is unfinished, storage may still write the object after a delete has removed the record, and
// nothing would ever find it. Those pending files are left to the cleanup.

export const BLOCKED_MESSAGE =
  "Your browser blocked the upload, or you're offline. Check your connection and try again.";
/** The only local address the bucket's CORS rules accept (docs/deployment.md). */
const LOCAL_UPLOAD_ORIGIN = "http://localhost:3000";

/** This machine or a private network: loopback, 10.x, 172.16-31.x, 192.168.x. Not a public IP. */
function isLocalHost(hostname: string): boolean {
  if (hostname === "localhost" || hostname === "[::1]") return true;
  const parts = hostname.split(".").map(Number);
  if (parts.length !== 4 || !/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) return false;
  const [a = 0, b = 0] = parts;
  return a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

/**
 * Why a direct upload could not be sent. On a local address other than the one the bucket allows,
 * the browser blocks it before it leaves, so say that instead of blaming the connection.
 */
export function blockedMessage(page: { hostname: string; origin: string }): string {
  if (isLocalHost(page.hostname) && page.origin !== LOCAL_UPLOAD_ORIGIN) {
    return `Photo uploads only work from ${LOCAL_UPLOAD_ORIGIN} while testing. Open the app there and try again.`;
  }
  return BLOCKED_MESSAGE;
}

export const FAILED_MESSAGE = "The photo didn't upload. Please try again.";

export type Upload =
  | { status: "idle" }
  | { status: "preparing" | "uploading"; name: string; preview?: string }
  | { status: "done"; name: string; preview?: string; fileId: string }
  | { status: "error"; name: string; preview?: string; message: string; canRetry: boolean };

/** Best effort. `keepalive` lets it finish if the page is closing. */
function discardFile(fileId: string) {
  void fetch(`/api/files/${fileId}`, { method: "DELETE", keepalive: true })?.catch(() => {});
}

const jpegName = (name: string, fallback: string) =>
  `${name.replace(/\.[^.]*$/, "") || fallback}.jpg`;

/** What differs between one kind of photo and another. The defaults are the receipt's. */
export type UploadOptions = {
  purpose?: "receipt" | "cover";
  compression?: Compression;
  fallbackName?: string;
  /** Shown when the bytes could not be sent or the server refused them. */
  failedMessage?: string;
};

export function useReceiptUpload({
  purpose = "receipt",
  compression = RECEIPT_COMPRESSION,
  fallbackName = "receipt",
  failedMessage = FAILED_MESSAGE,
}: UploadOptions = {}) {
  const [upload, setUpload] = useState<Upload>({ status: "idle" });
  // What the running upload owns. A new run or a cancel moves `run` on, so a late answer from an
  // older one is recognised and its file removed.
  const current = useRef<{
    run: number;
    abort?: AbortController;
    fileId?: string;
    preview?: string;
    file?: File;
  }>({ run: 0 });

  const release = useCallback(() => {
    const held = current.current;
    held.run += 1;
    held.abort?.abort();
    if (held.fileId) discardFile(held.fileId);
    if (held.preview) URL.revokeObjectURL?.(held.preview);
    held.abort = held.fileId = held.preview = held.file = undefined;
  }, []);

  useEffect(() => release, [release]);

  const start = useCallback(
    async (file: File) => {
      release();
      const held = current.current;
      const run = held.run;
      const stale = () => held.run !== run;
      const preview = URL.createObjectURL?.(file);
      held.preview = preview;
      held.file = file;
      held.abort = new AbortController();
      const name = jpegName(file.name, fallbackName);
      const base = { name, preview };

      const fail = (message: string, canRetry = true) => {
        if (held.fileId) discardFile(held.fileId);
        held.fileId = undefined;
        setUpload({ status: "error", ...base, message, canRetry });
      };
      const refused = (error: ApiFailure) =>
        fail(
          error.code === "NETWORK" ? BLOCKED_MESSAGE : error.message,
          error.code !== "FILE_TOO_LARGE" && error.code !== "STORAGE_FULL",
        );

      setUpload({ status: "preparing", ...base });
      let photo: Blob;
      try {
        photo = await compressImage(file, undefined, compression);
      } catch (err) {
        if (stale()) return;
        return fail(err instanceof ImageError ? err.message : failedMessage, false);
      }
      if (stale()) return;

      setUpload({ status: "uploading", ...base });
      const asked = await postJson<{
        fileId: string;
        uploadUrl: string;
        headers: Record<string, string>;
      }>("/api/files/upload-url", {
        purpose,
        contentType: "image/jpeg",
        sizeBytes: photo.size,
        fileName: name,
      });
      if (stale()) {
        if (asked.ok) discardFile(asked.data.fileId);
        return;
      }
      if (!asked.ok) return refused(asked.error);
      const { fileId, uploadUrl, headers } = asked.data;

      let sent: Response;
      try {
        sent = await fetch(uploadUrl, {
          method: "PUT",
          headers,
          body: photo,
          signal: held.abort.signal,
        });
      } catch {
        if (stale()) return;
        return fail(blockedMessage(window.location));
      }
      // It got there before a cancel could stop it: nothing more is coming, so it can go now.
      if (stale()) {
        if (sent.ok) discardFile(fileId);
        return;
      }
      if (!sent.ok) return fail(failedMessage);
      // Arrived whole: from here a cancel or a failed confirm deletes it.
      held.fileId = fileId;

      const confirmed = await postJson(`/api/files/${fileId}/confirm`);
      if (stale()) return;
      if (!confirmed.ok) return refused(confirmed.error);
      setUpload({ status: "done", ...base, fileId });
    },
    [release, purpose, compression, fallbackName, failedMessage],
  );

  const cancel = useCallback(() => {
    release();
    setUpload({ status: "idle" });
  }, [release]);

  const retry = useCallback(() => {
    const { file } = current.current;
    if (file) void start(file);
  }, [start]);

  /** The expense now holds the file: leaving the panel must not delete it. */
  const keep = useCallback(() => {
    current.current.fileId = undefined;
  }, []);

  /** The server would not take the file on save: drop it and offer another go. */
  const reject = useCallback((message: string) => {
    const held = current.current;
    if (held.fileId) discardFile(held.fileId);
    held.fileId = undefined;
    setUpload((u) =>
      u.status === "idle"
        ? u
        : { status: "error", name: u.name, preview: u.preview, message, canRetry: true },
    );
  }, []);

  const busy = upload.status === "preparing" || upload.status === "uploading";
  return { upload, busy, start, cancel, retry, keep, reject };
}
