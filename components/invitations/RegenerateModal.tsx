"use client";

import { useState } from "react";
import { Button } from "@/components/Button";
import { FormBanner } from "@/components/form/FormBanner";
import { Modal } from "@/components/ui/Modal";
import { postJson } from "@/lib/api-client";

type Props = {
  guest: { id: string; name: string };
  onClose: () => void;
  /** Called after the server made the new link. The new link is never shown. */
  onDone: () => void;
};

/** "The old link will stop working." Asks first, then makes the guest a new link. */
export function RegenerateModal({ guest, onClose, onDone }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function regenerate() {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    const res = await postJson(`/api/guests/${guest.id}/regenerate-link`);
    setBusy(false);
    if (!res.ok) return setError(res.error.message);
    onDone();
  }

  return (
    <Modal label="Regenerate link" onClose={() => !busy && onClose()}>
      <h2 className="font-display text-2xl text-plum">Regenerate link?</h2>
      <p className="mt-2 text-sm text-ink-body">The old link will stop working.</p>
      <p className="mt-2 text-xs text-ink-secondary">
        {guest.name} gets a new personal link. The email they were sent holds the old one, so they
        count as not yet invited until you send it again. Their replies are kept.
      </p>
      {error && <FormBanner className="mt-4">{error}</FormBanner>}
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button onClick={regenerate} disabled={busy}>
          {busy ? "Working…" : "Regenerate link"}
        </Button>
      </div>
    </Modal>
  );
}
