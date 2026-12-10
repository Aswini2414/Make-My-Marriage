"use client";

import { ConfirmDeleteModal } from "@/components/money/ConfirmDeleteModal";
import { deleteLine, sharedRemovalLine } from "@/modules/vendors/format";
import type { VendorItem } from "@/modules/vendors/types";

type Props = {
  vendor: Pick<VendorItem, "id" | "name" | "sharedWithCommunity" | "otherCouplesShare">;
  onClose: () => void;
  onDeleted: () => void;
};

/**
 * "Delete this vendor?" with what goes and what stays. The extra line about the shared list is
 * only there when no other couple shares the business (so its listing goes too).
 */
export function DeleteVendorModal({ vendor, onClose, onDeleted }: Props) {
  const extra = sharedRemovalLine(vendor);
  return (
    <ConfirmDeleteModal
      title="Delete this vendor?"
      line={extra ? `${deleteLine(vendor)} ${extra}` : deleteLine(vendor)}
      keepLabel="Keep vendor"
      deleteLabel="Delete vendor"
      path={`/api/vendors/${vendor.id}`}
      onClose={onClose}
      onDeleted={onDeleted}
    />
  );
}
