"use client";

import { type ChangeEvent, useEffect, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { CoverImage } from "@/components/site/CoverImage";
import { ImageOutlineIcon } from "@/components/icons";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { useToast } from "@/components/ui/Toast";
import { deleteJson, putJson } from "@/lib/api-client";
import { COVER_COMPRESSION } from "@/lib/image-compress";
import { useReceiptUpload } from "@/components/money/receipt/useReceiptUpload";
import { framingFromFields } from "@/modules/website/cover";
import { lookFor } from "@/modules/website/themes";
import { Card } from "./Card";
import { CoverAdjuster } from "./CoverAdjuster";
import { headingStyle, initials } from "./LookCard";
import type { Couple, Website } from "./types";

export const COVER_FAILED_MESSAGE = "We couldn’t upload that photo. Try a JPG or PNG.";

type Props = {
  website: Website;
  couple: Couple;
  /** A short-lived signed link to the saved photo, or undefined. Never stored. */
  coverUrl?: string;
  onSaved: (website: Website) => void;
};

/** The cover photo: shown, replaced (shrink, upload, confirm, then set) or removed. */
export function CoverCard({ website, couple, coverUrl, onSaved }: Props) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const { upload, busy, start, cancel, retry, keep, reject } = useReceiptUpload({
    purpose: "cover",
    compression: COVER_COMPRESSION,
    fallbackName: "cover",
    failedMessage: COVER_FAILED_MESSAGE,
  });
  const [setting, setSetting] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string>();
  const [confirming, setConfirming] = useState(false);
  const [broken, setBroken] = useState<string>();
  // Open right after a new photo was set ("fresh"), or from the Adjust button.
  const [adjusting, setAdjusting] = useState<"fresh" | "adjust">();
  const claimed = useRef<string>(undefined);

  // The upload is on its way to storage; once it has arrived, make it the cover.
  useEffect(() => {
    if (upload.status !== "done" || claimed.current === upload.fileId) return;
    claimed.current = upload.fileId;
    const fileId = upload.fileId;
    setSetting(true);
    void putJson<{ website: Website }>("/api/wedding/website/cover", { fileId }).then((res) => {
      setSetting(false);
      if (!res.ok) return reject(res.error.fields?.fileId ?? res.error.message);
      keep();
      cancel();
      onSaved(res.data.website);
      toast("Cover photo saved");
      setAdjusting("fresh");
    });
  }, [upload, reject, keep, cancel, onSaved, toast]);

  function picked(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Cleared, so choosing the same photo again still counts.
    e.target.value = "";
    if (file) void start(file);
  }

  async function remove() {
    setRemoveError(undefined);
    setRemoving(true);
    const res = await deleteJson<{ website: Website }>("/api/wedding/website/cover");
    if (!res.ok) {
      setRemoving(false);
      return setRemoveError(res.error.message);
    }
    setRemoving(false);
    setConfirming(false);
    onSaved(res.data.website);
    toast("Cover photo removed");
  }

  const working = busy || setting;
  const hasCover = !!website.coverFileId;
  const showImage = hasCover && coverUrl && broken !== coverUrl;
  const look = lookFor(website.theme);
  const progress = upload.status === "preparing" ? 25 : upload.status === "uploading" ? 60 : 90;

  return (
    <Card id="cover" title="Cover photo">
      <div className="relative mb-4 aspect-video w-full overflow-hidden rounded-input border border-border bg-ivory">
        {upload.status === "error" ? (
          <div
            role="alert"
            className="flex size-full flex-col items-center justify-center gap-3 border border-error-border bg-error-bg px-6 text-center"
          >
            <p className="text-sm text-error">{upload.message}</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {upload.canRetry && (
                <Button variant="secondary" className="h-9 px-4" onClick={retry}>
                  Try again
                </Button>
              )}
              <Button
                variant="secondary"
                className="h-9 px-4"
                onClick={() => input.current?.click()}
              >
                Choose another photo
              </Button>
              <button
                type="button"
                onClick={cancel}
                className="h-9 px-3 text-xs text-ink-secondary hover:text-ink"
              >
                Dismiss
              </button>
            </div>
          </div>
        ) : working ? (
          <div
            role="status"
            className="flex size-full flex-col items-center justify-center gap-3 px-10"
          >
            <p className="text-sm font-medium text-ink">
              {upload.status === "preparing"
                ? "Getting your photo ready…"
                : upload.status === "uploading"
                  ? "Uploading cover photo…"
                  : "Saving…"}
            </p>
            <div
              role="progressbar"
              aria-label="Cover photo upload"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
              className="h-2 w-full max-w-xs overflow-hidden rounded-full bg-lilac"
            >
              <div
                className="h-full rounded-full bg-plum transition-[width]"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        ) : showImage ? (
          // A short-lived signed link, never stored. Framed as it is saved, like the site.
          <CoverImage
            src={coverUrl}
            alt="Your cover photo"
            framing={framingFromFields(website)}
            fit={website.coverFit}
            onError={() => setBroken(coverUrl)}
            priority={false}
          />
        ) : (
          <div
            className="flex size-full flex-col items-center justify-center gap-2 text-center"
            style={{ background: look.palette.soft }}
          >
            <ImageOutlineIcon className="size-7 text-ink-subtle" aria-hidden="true" />
            <span style={headingStyle(look, "26px")}>{initials(couple)}</span>
            <span className="text-xs text-ink-secondary">
              {hasCover ? "We couldn’t load your photo just now." : "No cover photo yet"}
            </span>
          </div>
        )}
      </div>

      <input
        ref={input}
        type="file"
        accept="image/*"
        aria-label="Choose a cover photo"
        className="sr-only"
        tabIndex={-1}
        onChange={picked}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="secondary"
          className="h-11 px-6"
          disabled={working}
          onClick={() => input.current?.click()}
        >
          {hasCover ? "Replace photo" : "Add photo"}
        </Button>
        {showImage && (
          <Button
            variant="secondary"
            className="h-11 px-6"
            disabled={working}
            onClick={() => setAdjusting("adjust")}
          >
            Adjust
          </Button>
        )}
        {hasCover && (
          <button
            type="button"
            disabled={working}
            onClick={() => setConfirming(true)}
            className="flex h-11 items-center rounded-full px-4 text-sm text-ink-secondary transition-colors hover:text-ink disabled:opacity-50"
          >
            Remove photo
          </button>
        )}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-ink-secondary">
        Any photo works, tall or wide. Use Adjust to choose what stays in view. We shrink big photos
        for you.
      </p>

      {adjusting && hasCover && (
        <CoverAdjuster
          website={website}
          coverUrl={coverUrl}
          couple={`${couple.brideName} & ${couple.groomName}`}
          date={couple.weddingDate}
          fresh={adjusting === "fresh"}
          onClose={() => setAdjusting(undefined)}
          onSaved={onSaved}
        />
      )}
      {confirming && (
        <ConfirmModal
          title="Remove your cover photo?"
          keepLabel="Keep photo"
          confirmLabel="Remove photo"
          busy={removing}
          error={removeError}
          onKeep={() => {
            setConfirming(false);
            setRemoveError(undefined);
          }}
          onConfirm={() => void remove()}
        >
          The photo will be deleted. You can add another one any time.
        </ConfirmModal>
      )}
    </Card>
  );
}
