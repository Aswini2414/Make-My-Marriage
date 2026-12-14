"use client";

import { useState } from "react";
import { Button } from "@/components/Button";
import { Modal } from "@/components/ui/Modal";
import { postJson } from "@/lib/api-client";

export const REPORT_LIMIT_MESSAGE =
  "You've sent a lot of reports just now. Wait a minute and try again.";

type Props = {
  entry: { id: string; name: string };
  onClose: () => void;
  onReported: () => void;
};

/** "Report this listing?": a dialog on desktop, a bottom sheet on phones. */
export function ReportDialog({ entry, onClose, onReported }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function report() {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    const result = await postJson(`/api/shared-vendors/${entry.id}/report`);
    setBusy(false);
    // A second report from this wedding is answered like the first, so it reads the same here.
    if (result.ok) return onReported();
    setError(result.error.code === "RATE_LIMITED" ? REPORT_LIMIT_MESSAGE : result.error.message);
  }

  return (
    <Modal label={`Report ${entry.name}`} onClose={busy ? () => {} : onClose} sheet>
      <h2 className="font-display text-[28px] leading-tight text-ink">
        Report this <em className="text-champagne-deep">listing</em>?
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-ink-body">
        Tell us if it is wrong, spam or not a real business.
      </p>
      {error && (
        <p role="alert" className="mt-4 rounded-input bg-error-bg px-3 py-2 text-[13px] text-error">
          {error}
        </p>
      )}
      <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" disabled={busy} onClick={onClose} data-autofocus>
          Cancel
        </Button>
        <Button disabled={busy} onClick={() => void report()}>
          {busy ? "Reporting…" : "Report"}
        </Button>
      </div>
    </Modal>
  );
}
