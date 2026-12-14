"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ConfirmModal } from "@/components/ui/ConfirmModal";

/**
 * While `dirty`, closing or reloading the tab asks the browser to confirm, and a click on a link
 * to another page of this app asks first. (The App Router has no hook to stop a navigation, so
 * links are caught when clicked. The browser's Back button is not intercepted.)
 * Render the returned `dialog` somewhere on the page.
 */
export function useUnsavedGuard(dirty: boolean) {
  const router = useRouter();
  const [target, setTarget] = useState<string>();

  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.(
        "a[href]",
      ) as HTMLAnchorElement | null;
      if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download"))
        return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search)
        return;
      event.preventDefault();
      event.stopPropagation();
      setTarget(url.pathname + url.search + url.hash);
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty]);

  const dialog = target ? (
    <ConfirmModal
      title="Leave without saving?"
      keepLabel="Stay here"
      confirmLabel="Leave"
      onKeep={() => setTarget(undefined)}
      onConfirm={() => {
        const next = target;
        setTarget(undefined);
        router.push(next);
      }}
    >
      You have changes that aren’t saved yet. If you leave now, they will be lost.
    </ConfirmModal>
  ) : null;

  return { dialog };
}
