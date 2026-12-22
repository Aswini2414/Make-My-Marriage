"use client";

import {
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  COVER_DEFAULTS,
  type CoverFit,
  type CoverFraming,
  clampFraming,
  dragToFocus,
  nudgeFocus,
  sameFraming,
  withZoom,
} from "@/modules/website/cover";

export const ZOOM_STEP = 0.1;
/** How long the user must stop before a change is announced to screen readers. */
export const ANNOUNCE_AFTER_MS = 600;

type Size = { width: number; height: number };

/**
 * The adjuster's state: the framing being tried (not saved until the page says so), what it
 * started from, and a sparse spoken message. The drag, key and pinch handlers all change the same
 * framing, so the two previews always show the same thing.
 */
export function useCoverAdjuster(initial: CoverFraming, initialFit: CoverFit = "fill") {
  const [start] = useState(() => clampFraming(initial));
  const [startFit] = useState<CoverFit>(initialFit);
  // Switching mode never touches `framing`, so switching back finds the fill settings as they were.
  const [fit, setFitState] = useState<CoverFit>(initialFit);
  const [framing, setFraming] = useState<CoverFraming>(start);
  const [message, setMessage] = useState("");
  const last = useRef<{ moved: boolean; zoomed: boolean }>({ moved: false, zoomed: false });
  const [touched, setTouched] = useState(0);
  // The same words twice in a row would not be read again, so every other one ends in an
  // invisible character.
  const said = useRef(0);

  // Said once the user pauses, never for every pixel of a drag.
  useEffect(() => {
    if (!touched) return;
    const timer = setTimeout(() => {
      const { moved, zoomed } = last.current;
      // Nothing pending (a mode switch cleared it): leave the mode message alone.
      if (!moved && !zoomed) return;
      last.current = { moved: false, zoomed: false };
      said.current += 1;
      const words = [moved && "Focus moved.", zoomed && `Zoom ${framing.zoom.toFixed(1)}x.`]
        .filter(Boolean)
        .join(" ");
      setMessage(words && said.current % 2 ? `${words}\u200b` : words);
    }, ANNOUNCE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [touched, framing.zoom]);

  function apply(next: CoverFraming) {
    if (next.focusX !== framing.focusX || next.focusY !== framing.focusY) last.current.moved = true;
    if (next.zoom !== framing.zoom) last.current.zoomed = true;
    setFraming(next);
    setTouched((n) => n + 1);
  }

  function setFit(next: CoverFit) {
    if (next === fit) return;
    setFitState(next);
    // A drag or zoom message still waiting must not replace this one.
    last.current = { moved: false, zoomed: false };
    said.current += 1;
    const words = next === "fit" ? "Showing the whole photo" : "Filling the frame";
    setMessage(said.current % 2 ? `${words}\u200b` : words);
  }

  return {
    framing,
    start,
    fit,
    setFit,
    changed: !sameFraming(framing, start) || fit !== startFit,
    message,
    set: apply,
    nudge: (dx: number, dy: number) => apply(nudgeFocus(framing, dx, dy)),
    zoomTo: (zoom: number) => apply(withZoom(framing, zoom)),
    zoomBy: (delta: number) =>
      apply(withZoom(framing, Math.round((framing.zoom + delta) * 100) / 100)),
    reset: () => {
      if (fit === "fit") {
        // Only the mode change is announced.
        setFraming({ ...COVER_DEFAULTS });
        setFit("fill");
      } else {
        apply({ ...COVER_DEFAULTS });
      }
    },
  };
}

export type CoverAdjuster = ReturnType<typeof useCoverAdjuster>;

/** Mouse and touch dragging, pinch to zoom and arrow keys for one preview frame. */
export function useFrameGestures(
  frame: RefObject<HTMLElement | null>,
  adjuster: CoverAdjuster,
  image: Size | undefined,
) {
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const base = useRef<{ framing: CoverFraming; x: number; y: number; distance: number }>(undefined);

  const distance = () => {
    const [a, b] = [...pointers.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const centre = () => {
    const all = [...pointers.current.values()];
    const n = all.length || 1;
    return {
      x: all.reduce((sum, p) => sum + p.x, 0) / n,
      y: all.reduce((sum, p) => sum + p.y, 0) / n,
    };
  };
  const rebase = () => {
    const c = centre();
    base.current = { framing: adjuster.framing, x: c.x, y: c.y, distance: distance() };
  };

  return {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      rebase();
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      if (!pointers.current.has(e.pointerId) || !base.current) return;
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const rect = frame.current?.getBoundingClientRect();
      if (!rect || !rect.width || !rect.height || !image) return;
      const from = base.current;
      let next = from.framing;
      if (pointers.current.size >= 2 && from.distance > 0) {
        next = withZoom(next, from.framing.zoom * (distance() / from.distance));
      }
      const c = centre();
      next = dragToFocus(
        next,
        c.x - from.x,
        c.y - from.y,
        { width: rect.width, height: rect.height },
        image,
      );
      // Keep what the drag started from, not a rounded copy, so a long drag does not creep.
      if (!sameFraming(next, adjuster.framing)) adjuster.set(next);
    },
    onPointerUp(e: PointerEvent<HTMLElement>) {
      pointers.current.delete(e.pointerId);
      if (pointers.current.size) rebase();
      else base.current = undefined;
    },
    onKeyDown(e: KeyboardEvent<HTMLElement>) {
      const step = e.shiftKey ? 5 : 1;
      const move: Record<string, [number, number]> = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      };
      const by = move[e.key];
      if (!by) return;
      e.preventDefault();
      adjuster.nudge(by[0], by[1]);
    },
  };
}
