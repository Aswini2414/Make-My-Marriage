"use client";

import { useEffect, useRef, useState } from "react";
import { RowMenu } from "@/components/ui/RowMenu";
import { useToast } from "@/components/ui/Toast";
import { photoCountText } from "@/modules/photos/format";
import type { QrCodeItem } from "@/modules/photos/types";
import { QrPreview } from "./QrPreview";
import { Switch } from "./Switch";

export type Couple = { bride: string; groom: string };

const pill =
  "flex h-9 items-center rounded-full border border-border bg-surface px-4 text-[13px] font-medium text-ink transition-colors hover:bg-ivory";

/** One row of the QR codes card: preview, name, count, the switch, and the card and link actions. */
export function QrRow({
  item,
  couple,
  pending,
  onToggle,
}: {
  item: QrCodeItem;
  couple: Couple;
  pending: boolean;
  onToggle: (next: boolean) => void;
}) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const status = item.uploadsOpen ? "Uploads on" : "Uploads closed";

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  useEffect(() => {
    if (manual) field.current?.select();
  }, [manual]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(item.uploadUrl);
      setManual(false);
      setCopied(true);
    } catch {
      // The browser refused the clipboard: show the link already selected, ready for Ctrl+C.
      setManual(true);
    }
  }

  async function download(kind: "png" | "pdf") {
    if (preparing) return;
    setPreparing(true);
    try {
      const { downloadCard } = await import("./card");
      await downloadCard(kind, {
        bride: couple.bride,
        groom: couple.groom,
        event: item.eventId ? item.label : null,
        url: item.uploadUrl,
      });
    } catch (err) {
      console.error("Card download failed", err);
      toast("We couldn't prepare the card. Please try again.", "error");
    } finally {
      setPreparing(false);
    }
  }

  const menu = [
    { label: "Download PNG", onSelect: () => void download("png") },
    { label: "Download PDF (A5)", onSelect: () => void download("pdf") },
  ];

  return (
    <li className="py-3.5">
      <div className="flex items-center gap-2 sm:gap-4">
        <div className="shrink-0 max-[359px]:hidden">
          <QrPreview url={item.uploadUrl} muted={!item.uploadsOpen} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium text-ink">{item.label}</div>
          <div className="text-[13px] leading-snug text-ink-secondary">
            {photoCountText(item.photoCount)}
            <span aria-hidden="true" className="max-[359px]:hidden sm:hidden">
              {" · "}
              {status}
            </span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Switch
            checked={item.uploadsOpen}
            disabled={pending}
            onChange={onToggle}
            label={`Uploads for ${item.label}`}
          />
          <span
            className={`hidden w-28 text-[13px] sm:inline ${item.uploadsOpen ? "text-ink" : "text-ink-secondary"}`}
          >
            {status}
          </span>
        </div>
        <div className="hidden shrink-0 items-center gap-2 sm:flex">
          <RowMenu name={item.label} triggerLabel="Download card" busy={preparing} items={menu} />
          <CopyButton onClick={copy} copied={copied} name={item.label} />
        </div>
        <div className="-mr-2 flex shrink-0 items-center gap-1 sm:hidden">
          <CopyButton onClick={copy} copied={copied} name={item.label} short />
          <RowMenu name={item.label} busy={preparing} items={menu} />
        </div>
      </div>
      <span role="status" className="sr-only">
        {copied ? "Link copied" : ""}
      </span>
      {manual && (
        <div className="mt-3 flex flex-col gap-1.5 pl-0 sm:pl-14">
          <label htmlFor={`link-${item.id}`} className="text-xs text-ink-secondary">
            Your browser blocked copying. Select the link and copy it.
          </label>
          <input
            id={`link-${item.id}`}
            ref={field}
            readOnly
            value={item.uploadUrl}
            onFocus={(e) => e.currentTarget.select()}
            className="h-11 w-full rounded-input border border-border bg-ivory px-3 text-[13px] text-ink"
          />
        </div>
      )}
    </li>
  );
}

function CopyButton({
  onClick,
  copied,
  name,
  short,
}: {
  onClick: () => void;
  copied: boolean;
  name: string;
  short?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Copy link for ${name}`}
      className={`${pill} ${short ? "h-9 px-3" : ""}`}
    >
      <span aria-hidden="true">{copied ? "Copied" : short ? "Copy" : "Copy link"}</span>
    </button>
  );
}
