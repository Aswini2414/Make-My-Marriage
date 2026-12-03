"use client";

import { useState } from "react";
import { Button } from "@/components/Button";
import { postJson } from "@/lib/api-client";
import { CUTOFF_PASSED } from "@/modules/invitations/format";
import type { SendView } from "@/modules/invitations/service";
import { FailedList, useFailedGuests } from "./FailedList";

type Props = {
  /** The last send, finished with failures. */
  send: SendView;
  /** Why nothing can be sent right now (cut-off or settings); Retry is off while set. */
  blocked?: string;
  onRetried: (send: SendView) => void;
};

/** The last send's failures stay on the page, so they can be retried after a reload too. */
export function LastFailures({ send, blocked, onRetried }: Props) {
  const guests = useFailedGuests(send.id, send.failed, send.completedAt ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function retry() {
    if (busy || blocked) return;
    setBusy(true);
    setError(undefined);
    const res = await postJson<{ send: SendView }>(
      `/api/invitations/sends/${send.id}/retry-failed`,
    );
    setBusy(false);
    if (res.ok) return onRetried(res.data.send);
    setError(res.error.fields?.cutoff ?? res.error.message);
  }

  return (
    <section className="space-y-3" aria-label="Problems in the last send">
      <FailedList count={send.failed} guests={guests} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="min-w-0 text-xs text-ink-secondary">
          {error ?? blocked ?? "From your last send."}
        </p>
        <Button variant="secondary" size="md" onClick={retry} disabled={busy || !!blocked}>
          {busy ? "Retrying…" : blocked === CUTOFF_PASSED ? "Replies closed" : "Retry failed"}
        </Button>
      </div>
    </section>
  );
}
