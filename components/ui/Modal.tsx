"use client";

import { type ReactNode, useRef } from "react";
import { useFocusTrap } from "./useFocusTrap";

type Props = {
  /** Read out by screen readers; the visible heading lives in `children`. */
  label: string;
  onClose: () => void;
  /** On phones, slide up from the bottom as a sheet instead of sitting in the middle. */
  sheet?: boolean;
  /** A wide dialog (full screen on phones) for content that needs room. */
  large?: boolean;
  children: ReactNode;
};

/** A centred dialog over a dimmed page. Mount it only while it is open. */
export function Modal({ label, onClose, sheet, large, children }: Props) {
  const panel = useRef<HTMLDivElement>(null);
  useFocusTrap(panel, onClose);

  return (
    <div
      className={`fixed inset-0 z-50 flex justify-center ${
        sheet ? "items-end sm:items-center sm:p-4" : "items-center p-4"
      }`}
    >
      <div className="absolute inset-0 bg-plum/45" onClick={onClose} aria-hidden="true" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={`relative w-full overflow-y-auto border border-border bg-surface p-6 shadow-md sm:rounded-card sm:p-7 ${
          large
            ? "h-full sm:h-auto sm:max-h-full sm:max-w-3xl"
            : `max-h-full sm:max-w-[500px] ${
                sheet
                  ? "rounded-t-card pb-[max(1.5rem,env(safe-area-inset-bottom))]"
                  : "max-w-[500px] rounded-card"
              }`
        }`}
      >
        {children}
      </div>
    </div>
  );
}
