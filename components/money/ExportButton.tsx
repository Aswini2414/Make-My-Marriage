"use client";

import { useState } from "react";
import { Button } from "@/components/Button";
import { DownloadOutlineIcon } from "@/components/icons";
import { downloadFile } from "@/lib/download";

/** "Export to Excel": downloads the log with the filters now on. A failure is a quiet line. */
export function ExportButton({ path, fallbackName }: { path: string; fallbackName: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string>();

  async function run() {
    if (busy) return;
    setBusy(true);
    setMessage(undefined);
    const result = await downloadFile(path, fallbackName);
    setBusy(false);
    if (!result.ok) setMessage(result.message);
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button variant="secondary" onClick={() => void run()} disabled={busy} aria-busy={busy}>
        <DownloadOutlineIcon className="size-[18px] text-ink-secondary" />
        {busy ? "Preparing…" : "Export to Excel"}
      </Button>
      {message && (
        <p role="alert" className="max-w-[260px] text-right text-xs text-error">
          {message}
        </p>
      )}
    </div>
  );
}
