"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { CheckCircleIcon, InfoOutlineIcon } from "@/components/icons";

// A short message that fades after a few seconds ("Link copied", "Theme saved"). Mount one
// <ToastProvider> around the page; call useToast() below it.

const SHOW_MS = 3000;

/** "error" is a muted maroon message ("Couldn't save"), never an alarm. */
export type ToastTone = "success" | "error";
type Toast = { id: number; text: string; tone: ToastTone };
const ToastContext = createContext<(text: string, tone?: ToastTone) => void>(() => {});

export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((text: string, tone: ToastTone = "success") => {
    setToasts((all) => [...all.slice(-2), { id: Date.now() + Math.random(), text, tone }]);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-5 z-[60] flex flex-col items-center gap-2 px-4"
      >
        {toasts.map((toast) => (
          <ToastItem
            key={toast.id}
            text={toast.text}
            tone={toast.tone}
            onDone={() => setToasts((all) => all.filter((t) => t.id !== toast.id))}
          />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({ text, tone, onDone }: { text: string; tone: ToastTone; onDone: () => void }) {
  // The parent makes a new onDone on every render; the timer must start once per toast.
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    const timer = setTimeout(() => done.current(), SHOW_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div
      className={`flex items-center gap-2 rounded-full border px-4 py-2.5 text-[13px] shadow-md ${
        tone === "error"
          ? "border-error-border bg-error-bg text-error"
          : "border-success-border bg-success-bg text-success"
      }`}
    >
      {tone === "error" ? (
        <InfoOutlineIcon className="size-4 shrink-0" />
      ) : (
        <CheckCircleIcon className="size-4 shrink-0" />
      )}
      {text}
    </div>
  );
}
