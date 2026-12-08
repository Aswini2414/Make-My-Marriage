"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Set by the browser's Back and Forward, cleared once the page has been read again.
let wentBack = false;
if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => {
    wentBack = true;
  });
}

/**
 * Back and Forward bring a page out of the browser's cache with the numbers it had then, so after
 * either one the page is read again, once.
 */
export function RefreshAfterBack() {
  const router = useRouter();
  useEffect(() => {
    // The cached page can appear before the listener above has run, so look a moment later.
    const check = setTimeout(() => {
      if (!wentBack) return;
      wentBack = false;
      router.refresh();
    }, 0);
    return () => clearTimeout(check);
  }, [router]);
  return null;
}
