"use client";

import { useState } from "react";
import { Button } from "@/components/Button";
import { FormBanner } from "@/components/form/FormBanner";
import { Modal } from "@/components/ui/Modal";
import { postJson } from "@/lib/api-client";
import { cancelWarning } from "@/modules/invitations/format";
import type { SendView } from "@/modules/invitations/service";

type Props = {
  send: SendView;
  onClose: () => void;
  onDone: () => void;
};

/** Asks first, then stops an unfinished send so that a new one can be started. */
export function CancelSendModal({ send, onClose, onDone }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function cancel() {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    const res = await postJson(`/api/invitations/sends/${send.id}/cancel`);
    setBusy(false);
    if (!res.ok) return setError(res.error.message);
    onDone();
  }

  return (
    <Modal label="Cancel send" onClose={() => !busy && onClose()}>
      <h2 className="font-display text-2xl text-plum">Cancel this send?</h2>
      <p className="mt-2 text-sm text-ink-body">{cancelWarning(send)}</p>
      {error && <FormBanner className="mt-4">{error}</FormBanner>}
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onClose} disabled={busy}>
          Keep it
        </Button>
        <Button onClick={cancel} disabled={busy}>
          {busy ? "Cancelling…" : "Cancel send"}
        </Button>
      </div>
    </Modal>
  );
}
