"use client";

import { useState } from "react";
import { Button } from "@/components/Button";
import { FormBanner } from "@/components/form/FormBanner";
import { CopyOutlineIcon, OpenInNewIcon } from "@/components/icons";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { useToast } from "@/components/ui/Toast";
import { postJson } from "@/lib/api-client";
import { ADMIN_ONLY, Card, Chip } from "./Card";
import type { Website } from "./types";

type Props = {
  website: Website;
  isAdmin: boolean;
  onChange: (website: Website) => void;
};

/** Published or not, the full link, and the Admin's publish and unpublish. */
export function StatusCard({ website, isAdmin, onChange }: Props) {
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [copyFailed, setCopyFailed] = useState(false);

  async function change(path: "publish" | "unpublish") {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    const res = await postJson<{ website: Website }>(`/api/wedding/website/${path}`);
    setBusy(false);
    if (!res.ok) return setError(res.error.message);
    setConfirming(false);
    onChange(res.data.website);
    toast(path === "publish" ? "Your site is published" : "Your site is unpublished");
  }

  async function copy() {
    setCopyFailed(false);
    try {
      await navigator.clipboard.writeText(website.url);
      toast("Link copied");
    } catch {
      setCopyFailed(true);
    }
  }

  return (
    <Card
      id="status"
      title="Status"
      aside={website.published ? <Chip>Published</Chip> : <Chip tone="plain">Unpublished</Chip>}
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-input border border-border bg-ivory px-4 py-3 ${
          website.published ? "" : "opacity-60"
        }`}
      >
        <span className="min-w-0 text-sm break-all text-ink" data-testid="site-address">
          {website.url}
        </span>
        {website.published && (
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="secondary" className="h-9 px-4" onClick={() => void copy()}>
              <CopyOutlineIcon className="size-4" />
              Copy link
            </Button>
            <a
              href={website.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-plum bg-plum px-4 text-sm font-medium text-ivory transition-colors hover:bg-plum-hover"
            >
              Open site
              <OpenInNewIcon className="size-4" />
            </a>
          </div>
        )}
      </div>
      {copyFailed && (
        <p role="alert" className="mt-2 text-xs text-error">
          We couldn’t copy the link. Select it and copy it by hand.
        </p>
      )}
      {!website.published && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 flex-1 basis-56 text-xs leading-relaxed text-ink-secondary">
            Guests who open this link will see a “not available” message until you publish.
          </p>
          <a
            href={`${website.path}?preview=1`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-plum px-4 text-sm font-medium text-plum transition-colors hover:bg-lilac"
          >
            Preview
            <OpenInNewIcon className="size-4" />
          </a>
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-lilac pt-4">
        {isAdmin ? (
          <>
            <p className="text-xs text-ink-secondary">
              {website.published
                ? "Your site is live for anyone with the link."
                : "Nothing is shared until you publish."}
            </p>
            {website.published ? (
              <Button variant="outline" className="h-11 px-6" onClick={() => setConfirming(true)}>
                Unpublish
              </Button>
            ) : (
              <Button className="h-11 px-6" disabled={busy} onClick={() => void change("publish")}>
                {busy ? "Publishing…" : "Publish site"}
              </Button>
            )}
          </>
        ) : (
          <p className="text-xs text-ink-secondary">{ADMIN_ONLY}</p>
        )}
      </div>
      {error && !confirming && <FormBanner className="mt-4">{error}</FormBanner>}

      {confirming && (
        <ConfirmModal
          title="Unpublish your site?"
          keepLabel="Keep published"
          confirmLabel="Unpublish"
          busy={busy}
          error={error}
          onKeep={() => {
            setConfirming(false);
            setError(undefined);
          }}
          onConfirm={() => void change("unpublish")}
        >
          Guests who open your link will see a “not available” message. You can publish again any
          time.
        </ConfirmModal>
      )}
    </Card>
  );
}
