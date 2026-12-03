"use client";

import { useEffect, useState } from "react";
import { getJson } from "@/lib/api-client";
import type { GuestList } from "@/modules/guests/types";
import {
  findSampleGuest,
  NO_SAMPLE,
  NO_SAMPLE_IN_LIST,
  PREVIEW_FAILED,
  type SampleAudience,
  sampleGuestQuery,
} from "@/modules/invitations/format";
import type { SendKind } from "@/modules/invitations/kinds";

type Props = {
  kind: SendKind;
  /** A guest whose email to show. Left out: the first guest who has an email and an event. */
  guestId?: string;
  /** Without a `guestId`: the recipient list the sample guest is taken from. */
  audience?: SampleAudience;
  /** With "Only one event" chosen: the preview lists just that event, as the send will. */
  eventId?: string;
};

type Loaded = { subject: string; html: string };

// Give this a `key` made of its props, so a new kind, guest or event starts clean (no old email or
// error left on screen).

/**
 * "Preview email": the email as one guest would get it, shown in an iframe with an empty sandbox
 * (no scripts, no same-origin access, no top navigation, no popups, no forms). The preview holds
 * that guest's personal link, so it is never put in the address bar or logged.
 */
export function EmailPreview({ kind, guestId, audience, eventId }: Props) {
  const [email, setEmail] = useState<Loaded>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    let live = true;
    (async () => {
      let id = guestId;
      if (!id) {
        const sample = await findSampleGuest(async (cursor) => {
          // A closed or replaced preview stops reading.
          if (!live) return undefined;
          const res = await getJson<GuestList>(
            `/api/guests?${sampleGuestQuery(audience, eventId, cursor)}`,
          );
          return res.ok ? res.data : undefined;
        }, audience);
        if (!live) return;
        if (sample.failed) return setError(PREVIEW_FAILED);
        id = sample.id;
      }
      if (!id) return live && setError(audience ? NO_SAMPLE_IN_LIST : NO_SAMPLE);
      const res = await getJson<Loaded>(
        `/api/invitations/preview?guestId=${id}&kind=${kind}${eventId ? `&eventId=${eventId}` : ""}`,
      );
      if (!live) return;
      if (res.ok) setEmail(res.data);
      else setError(res.error.fields?.guestId ?? res.error.message);
    })();
    return () => {
      live = false;
    };
  }, [kind, guestId, audience, eventId]);

  if (error) {
    return (
      <p
        role="alert"
        className="rounded-input border border-error-border bg-error-bg p-3 text-xs text-error"
      >
        {error}
      </p>
    );
  }
  if (!email)
    return <p className="py-4 text-center text-xs text-ink-secondary">Loading the preview…</p>;
  return (
    <div className="space-y-2">
      <p className="text-[11px] text-ink-secondary">
        Subject: <span className="font-medium text-ink">{email.subject}</span>
      </p>
      <iframe
        title="Email preview"
        sandbox=""
        srcDoc={email.html}
        className="h-[440px] w-full rounded-input border border-border bg-surface"
      />
    </div>
  );
}
