"use client";
import { useState } from "react";
import { getJson, postJson } from "@/lib/api-client";

// Development only. Steps: ask for an upload link, PUT the file straight to storage, confirm,
// then show a link to view it. Every message is plain English; nothing from storage is shown.

type Upload = {
  fileId: string;
  uploadUrl: string;
  headers: Record<string, string>;
  expiresInSeconds: number;
};

const CORS_HINT =
  "The browser could not reach storage. Most often the bucket's CORS rules don't allow PUT from this address (" +
  "see docs/deployment.md, File storage). The app never changes CORS itself.";

export function StorageTest() {
  const [steps, setSteps] = useState<string[]>([]);
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const add = (s: string) => setSteps((all) => [...all, s]);

  async function run(file: File) {
    setSteps([]);
    setLink(null);
    setError(null);
    setBusy(true);
    try {
      const asked = await postJson<Upload>("/api/files/upload-url", {
        purpose: "receipt",
        contentType: file.type,
        sizeBytes: file.size,
        fileName: file.name,
      });
      if (!asked.ok) return setError(asked.error.message);
      add("1. Got an upload link.");
      const { fileId, uploadUrl, headers } = asked.data;

      let put: Response;
      try {
        put = await fetch(uploadUrl, { method: "PUT", headers, body: file });
      } catch {
        return setError(CORS_HINT);
      }
      if (!put.ok) return setError(`Storage refused the upload (status ${put.status}).`);
      add("2. Uploaded straight to storage.");

      const confirmed = await postJson<{ file: { sizeBytes: number } }>(
        `/api/files/${fileId}/confirm`,
        {},
      );
      if (!confirmed.ok) return setError(confirmed.error.message);
      add(`3. Confirmed (${confirmed.data.file.sizeBytes} bytes).`);

      const url = await getJson<{ url: string }>(`/api/files/${fileId}/download-url`);
      if (!url.ok) return setError(url.error.message);
      add("4. Got a view link (valid 10 minutes).");
      setLink(url.data.url);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-xl space-y-4 p-8">
      <h1 className="font-serif text-2xl">Storage test (development only)</h1>
      <p className="text-sm">Choose a JPEG, PNG or WebP up to 5 MB.</p>
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={busy}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void run(f);
        }}
      />
      <ol className="list-inside space-y-1 text-sm">
        {steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      {error && (
        <p role="alert" className="text-sm text-error">
          {error}
        </p>
      )}
      {link && (
        <a href={link} target="_blank" rel="noreferrer" className="text-sm underline">
          Open the uploaded file
        </a>
      )}
    </main>
  );
}
