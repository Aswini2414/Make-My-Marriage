"use client";

import { useEffect, useRef } from "react";

/**
 * Pauses the artwork's motion while the tab is hidden: sets `data-paused` on the site root, and
 * the stylesheet pauses every animation under it. Not an animation loop: it only listens.
 */
export function MotionGuard() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const root = ref.current?.closest(".site");
    if (!root) return;
    const sync = () => root.toggleAttribute("data-paused", document.hidden);
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);
  return <span ref={ref} hidden />;
}
