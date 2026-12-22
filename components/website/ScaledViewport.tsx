"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  /** The pretend page's width and window height in px (PREVIEW_VIEWPORT). */
  width: number;
  height: number;
  /** The theme's variables, so the page inside looks as it does to guests. */
  style: React.CSSProperties;
  children: React.ReactNode;
};

/**
 * A page drawn at its real width (so its layout, container queries and 80%-of-window rules give
 * what guests see) and scaled down to fit the box it is in. Not interactive: it is a picture.
 */
export function ScaledViewport({ width, height, style, children }: Props) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.3);
  const [pageHeight, setPageHeight] = useState(0);

  useEffect(() => {
    const box = outer.current;
    const page = inner.current;
    if (!box || !page || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      if (box.clientWidth) setScale(box.clientWidth / width);
      setPageHeight(page.offsetHeight);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    observer.observe(page);
    return () => observer.disconnect();
  }, [width]);

  return (
    <div
      ref={outer}
      className="relative w-full overflow-hidden"
      style={pageHeight ? { height: pageHeight * scale } : undefined}
    >
      <div
        ref={inner}
        className="origin-top-left"
        style={
          {
            ...style,
            width,
            transform: `scale(${scale})`,
            "--site-vh": `${height / 100}px`,
          } as React.CSSProperties
        }
      >
        {children}
      </div>
    </div>
  );
}
