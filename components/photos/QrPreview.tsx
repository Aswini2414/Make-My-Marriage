"use client";

import { useEffect, useState } from "react";
import { QrCode2Icon } from "@/components/icons";

// A small live QR code, made in the browser from the real upload address. The `qrcode` library is
// loaded only when the first preview needs it, so the page itself stays light. The picture is
// drawn as SVG shapes, never as markup from a string.

type Matrix = { size: number; dark: (row: number, col: number) => boolean };

const cache = new Map<string, Matrix>();

async function matrixFor(url: string): Promise<Matrix> {
  const known = cache.get(url);
  if (known) return known;
  const { default: QRCode } = await import("qrcode");
  const { modules } = QRCode.create(url, { errorCorrectionLevel: "Q" });
  const made = { size: modules.size, dark: (r: number, c: number) => !!modules.get(r, c) };
  cache.set(url, made);
  return made;
}

/** One path for the dark modules, merged into runs along each row. */
function pathOf(m: Matrix): string {
  const parts: string[] = [];
  for (let row = 0; row < m.size; row++) {
    let col = 0;
    while (col < m.size) {
      if (!m.dark(row, col)) {
        col++;
        continue;
      }
      const start = col;
      while (col < m.size && m.dark(row, col)) col++;
      parts.push(`M${start} ${row}h${col - start}v1h-${col - start}z`);
    }
  }
  return parts.join("");
}

export function QrPreview({ url, muted }: { url: string; muted?: boolean }) {
  const [matrix, setMatrix] = useState<Matrix | undefined>(cache.get(url));
  useEffect(() => {
    let live = true;
    matrixFor(url).then(
      (m) => live && setMatrix(m),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [url]);

  return (
    <div
      className={`flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface p-1 sm:size-10 sm:p-1.5 ${
        muted ? "opacity-50" : ""
      }`}
    >
      {matrix ? (
        // One module of white around the code, so it reads as a code even this small.
        <svg
          data-testid="qr-preview"
          viewBox={`-1 -1 ${matrix.size + 2} ${matrix.size + 2}`}
          className="size-full text-ink"
          shapeRendering="crispEdges"
          role="img"
          aria-label="QR code preview"
        >
          <path d={pathOf(matrix)} fill="currentColor" />
        </svg>
      ) : (
        <QrCode2Icon className="size-5 text-mauve" />
      )}
    </div>
  );
}
