"use client";

import { useCallback, useState } from "react";
import type { Size } from "@/modules/website/cover";

/**
 * The photo's own size, once the browser knows it. `report` is safe to call on every render (a
 * cached image reports straight away): it only updates when the size really changed.
 */
export function useImageSize(): [Size | undefined, (size: Size) => void] {
  const [size, setSize] = useState<Size>();
  const report = useCallback(
    (next: Size) =>
      setSize((prev) =>
        prev && prev.width === next.width && prev.height === next.height ? prev : next,
      ),
    [],
  );
  return [size, report];
}
