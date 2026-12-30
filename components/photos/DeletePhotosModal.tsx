"use client";

import { ConfirmModal } from "@/components/ui/ConfirmModal";

/** "Delete this photo?" / "Delete N photos?". Deleting is permanent, so the safe button is first. */
export function DeletePhotosModal({
  count,
  busy,
  error,
  onKeep,
  onConfirm,
}: {
  count: number;
  busy: boolean;
  error?: string;
  onKeep: () => void;
  onConfirm: () => void;
}) {
  const one = count === 1;
  return (
    <ConfirmModal
      title={one ? "Delete this photo?" : `Delete ${count} photos?`}
      keepLabel={one ? "Keep photo" : "Keep photos"}
      confirmLabel={one ? "Delete photo" : "Delete photos"}
      busy={busy}
      error={error}
      onKeep={onKeep}
      onConfirm={onConfirm}
    >
      {one
        ? "This will permanently remove the photo from your wedding gallery. Guests will no longer see it."
        : `This will permanently remove these ${count} photos from your wedding gallery. Guests will no longer see them.`}
    </ConfirmModal>
  );
}
