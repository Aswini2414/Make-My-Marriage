import { InfoOutlineIcon } from "@/components/icons";
import { storageNotice } from "@/modules/photos/format";
import type { Storage } from "@/modules/photos/types";

/** The calm notice at 80% of the cap and at 100%. Plain text, nothing to click. */
export function StorageNotice({ storage }: { storage: Storage }) {
  const notice = storageNotice(storage);
  if (!notice) return null;
  return (
    <div
      role="status"
      className="flex items-center gap-3 rounded-card border border-warning-border bg-warning-bg px-5 py-3.5 text-[13px] font-medium text-warning"
    >
      <InfoOutlineIcon className="size-5 shrink-0" />
      <span>{notice.text}</span>
    </div>
  );
}
