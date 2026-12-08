"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CloseOutlineIcon } from "@/components/icons";
import { useFocusTrap } from "@/components/ui/useFocusTrap";
import { getJson } from "@/lib/api-client";

type Props = {
  fileId: string;
  /** What the photo belongs to, read out by screen readers. */
  label: string;
  onClose: () => void;
};

/**
 * The receipt photo over a dimmed page. A fresh signed link is asked for every time it opens (and
 * on retry), since links expire; nothing stores them. Mount it only while it is open.
 */
export function ReceiptViewer({ fileId, label, onClose }: Props) {
  const panel = useRef<HTMLDivElement>(null);
  useFocusTrap(panel, onClose);
  const [attempt, setAttempt] = useState(0);
  const [url, setUrl] = useState<string>();
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    void getJson<{ url: string }>(`/api/files/${fileId}/download-url`).then((result) => {
      if (!live) return;
      if (result.ok) setUrl(result.data.url);
      else setFailed(true);
    });
    return () => {
      live = false;
    };
  }, [fileId, attempt]);

  const retry = useCallback(() => {
    setUrl(undefined);
    setLoaded(false);
    setFailed(false);
    setAttempt((n) => n + 1);
  }, []);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div
        data-testid="viewer-backdrop"
        className="absolute inset-0 bg-plum/70"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="relative flex max-h-full w-full max-w-[720px] flex-col rounded-card border border-border bg-surface shadow-md"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border py-2 pr-2 pl-5">
          <h2 className="font-display text-xl text-plum">Receipt</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            data-autofocus
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-secondary transition-colors hover:text-plum"
          >
            <CloseOutlineIcon className="size-6" />
          </button>
        </div>
        <div className="flex min-h-[240px] items-center justify-center overflow-auto p-4">
          {failed ? (
            <div role="alert" className="text-center">
              <p className="text-sm text-error">We couldn&rsquo;t open this photo.</p>
              <button
                type="button"
                onClick={retry}
                className="mt-3 h-11 rounded-full border border-border px-5 text-[13px] font-medium text-ink hover:bg-ivory"
              >
                Try again
              </button>
            </div>
          ) : (
            <>
              {!loaded && (
                <p role="status" className="text-sm text-ink-secondary">
                  Loading photo…
                </p>
              )}
              {url && (
                // A short-lived signed link: the image optimiser can't (and shouldn't) fetch it.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={url}
                  alt={label}
                  referrerPolicy="no-referrer"
                  onLoad={() => setLoaded(true)}
                  onError={() => setFailed(true)}
                  className={loaded ? "max-h-[75vh] max-w-full object-contain" : "sr-only"}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
