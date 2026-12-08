"use client";

import { type ChangeEvent, type ReactNode, useEffect, useState } from "react";
import { AddPhotoIcon, ReceiptLongIcon } from "@/components/icons";
import { getJson } from "@/lib/api-client";
import { formatShortDate, todayIST } from "@/lib/dates";
import type { Upload } from "./useReceiptUpload";

export type SavedReceipt = { fileId: string; name?: string; uploadedAt?: string };

type Props = {
  /** The receipt the expense already has, unless it is being removed. */
  saved?: SavedReceipt;
  /** The saved photo was removed in this panel and goes when the expense is saved. */
  removing: boolean;
  upload: Upload;
  onPick: (file: File) => void;
  onCancelUpload: () => void;
  onRetry: () => void;
  onRemoveSaved: () => void;
  onView: () => void;
};

const label = "mb-2 block text-[11px] font-semibold tracking-wider text-ink-secondary uppercase";
const action = "flex h-9 shrink-0 items-center rounded-full px-1.5 text-xs hover:underline";

/** A small square: the photo when there is one to show, else the receipt icon. */
function Thumb({ src }: { src?: string }) {
  // Which address failed, so a new one gets its own chance.
  const [broken, setBroken] = useState<string>();
  return (
    <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-lilac text-plum">
      {src && broken !== src ? (
        // A local preview or a short-lived signed link: nothing for the image optimiser.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setBroken(src)}
          className="size-full object-cover"
        />
      ) : (
        <ReceiptLongIcon className="size-5" />
      )}
    </span>
  );
}

function Row({
  src,
  name,
  detail,
  children,
}: {
  src?: string;
  name: string;
  detail: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-input border border-border bg-ivory p-3">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Thumb src={src} />
        <div className="min-w-0">
          <p className="truncate text-[13px] font-medium text-ink" title={name}>
            {name}
          </p>
          <div className="text-[11px] text-ink-secondary">{detail}</div>
        </div>
      </div>
      <div className="ml-auto flex items-center gap-2">{children}</div>
    </div>
  );
}

function SavedRow({
  saved,
  onView,
  onRemove,
}: {
  saved: SavedReceipt;
  onView: () => void;
  onRemove: () => void;
}) {
  const [thumb, setThumb] = useState<string>();
  useEffect(() => {
    let live = true;
    void getJson<{ url: string }>(`/api/files/${saved.fileId}/download-url`).then((result) => {
      if (live && result.ok) setThumb(result.data.url);
    });
    return () => {
      live = false;
    };
  }, [saved.fileId]);

  return (
    <Row
      src={thumb}
      name={saved.name ?? "Receipt photo"}
      detail={
        saved.uploadedAt
          ? `Uploaded ${formatShortDate(todayIST(new Date(saved.uploadedAt)))}`
          : "Uploaded"
      }
    >
      <button type="button" onClick={onView} className={`${action} font-medium text-plum`}>
        View
      </button>
      <button type="button" onClick={onRemove} className={`${action} text-error`}>
        Remove photo
      </button>
    </Row>
  );
}

/** The receipt part of the expense panel: add a photo, watch it upload, or manage the saved one. */
export function ReceiptField({
  saved,
  removing,
  upload,
  onPick,
  onCancelUpload,
  onRetry,
  onRemoveSaved,
  onView,
}: Props) {
  function picked(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Cleared, so picking the same photo again still counts as a change.
    e.target.value = "";
    if (file) onPick(file);
  }

  const remove = (
    <button type="button" onClick={onCancelUpload} className={`${action} text-error`}>
      Remove photo
    </button>
  );

  let body: ReactNode;
  if (upload.status === "preparing" || upload.status === "uploading") {
    body = (
      <Row
        src={upload.preview}
        name={upload.name}
        detail={
          <span role="status">
            {upload.status === "preparing" ? "Preparing…" : "Uploading…"}
            <span className="mt-1 block h-1 w-32 animate-pulse rounded-full bg-mauve" />
          </span>
        }
      >
        {remove}
      </Row>
    );
  } else if (upload.status === "done") {
    body = (
      <Row src={upload.preview} name={upload.name} detail="Ready. It is saved with the expense.">
        {remove}
      </Row>
    );
  } else if (upload.status === "error") {
    body = (
      <>
        <Row src={upload.preview} name={upload.name} detail="Not uploaded">
          {upload.canRetry && (
            <button type="button" onClick={onRetry} className={`${action} font-medium text-plum`}>
              Try again
            </button>
          )}
          {remove}
        </Row>
        <p role="alert" className="mt-1.5 text-xs text-error">
          {upload.message}
        </p>
        {removing && (
          <p className="mt-1.5 text-xs text-ink-secondary">
            {upload.canRetry ? "Try again, or choose" : "Choose"} Remove photo before saving. The
            old photo is removed when you save.
          </p>
        )}
      </>
    );
  } else if (saved && !removing) {
    body = <SavedRow saved={saved} onView={onView} onRemove={onRemoveSaved} />;
  } else {
    body = (
      <>
        <label className="flex cursor-pointer flex-col items-center gap-0.5 rounded-input border border-dashed border-border bg-ivory/60 p-5 text-center transition-colors focus-within:ring-[3px] focus-within:ring-plum/12 hover:bg-ivory">
          <AddPhotoIcon className="mb-1 size-[22px] text-ink-secondary" />
          <span className="text-[13px] font-medium text-ink">Add a photo of the receipt</span>
          <span className="text-xs text-ink-secondary">
            JPG or PNG. We shrink it before uploading.
          </span>
          <input type="file" accept="image/*" onChange={picked} className="sr-only" />
        </label>
        {removing && (
          <p className="mt-1.5 text-xs text-ink-secondary">
            The old photo is removed when you save.
          </p>
        )}
      </>
    );
  }

  return (
    <div>
      <span className={label}>Receipt photo</span>
      {body}
    </div>
  );
}
