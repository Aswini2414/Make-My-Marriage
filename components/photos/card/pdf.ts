import type { QrMatrix, QrPlacement } from "./render";
import { QUIET_MODULES } from "./render";

// A one-page PDF written by hand: the card as a JPEG picture (without its QR code) and the code
// itself drawn as vector rectangles on top, so it stays sharp at any print size. No server imports.

/** A5 in points (1/72 inch): 148 x 210 mm. At 300 dpi one pixel is 0.24 points. */
export const A5_POINTS = { width: 419.52, height: 595.2 } as const;
export const POINTS_PER_PIXEL = 72 / 300;

const enc = new TextEncoder();
const num = (n: number) => (Math.round(n * 1000) / 1000).toString();

/**
 * The page's drawing commands for the code: one rectangle for each run of dark modules in a row.
 * Exported so a test can read them back.
 */
export function qrVectorOps(matrix: QrMatrix, place: QrPlacement, pageHeightPx: number): string {
  const k = POINTS_PER_PIXEL;
  const ops: string[] = [];
  for (let row = 0; row < matrix.size; row++) {
    let col = 0;
    while (col < matrix.size) {
      if (!matrix.dark(row, col)) {
        col++;
        continue;
      }
      const start = col;
      while (col < matrix.size && matrix.dark(row, col)) col++;
      const x = place.x + (start + QUIET_MODULES) * place.scale;
      const top = place.y + (row + QUIET_MODULES) * place.scale;
      // PDF's origin is the bottom-left corner.
      const yPdf = (pageHeightPx - (top + place.scale)) * k;
      ops.push(
        `${num(x * k)} ${num(yPdf)} ${num((col - start) * place.scale * k)} ${num(place.scale * k)} re`,
      );
    }
  }
  return ops.join("\n");
}

export function buildPdf(input: {
  jpeg: Uint8Array;
  imageWidth: number;
  imageHeight: number;
  matrix: QrMatrix;
  placement: QrPlacement;
  /** The ink colour of the code, as 0 to 1 red, green and blue. */
  rgb: [number, number, number];
}): Uint8Array {
  const { width: pw, height: ph } = A5_POINTS;
  const content =
    `q ${num(pw)} 0 0 ${num(ph)} 0 0 cm /Im0 Do Q\n` +
    `${input.rgb.map(num).join(" ")} rg\n` +
    `${qrVectorOps(input.matrix, input.placement, input.imageHeight)}\nf\n`;
  const contentBytes = enc.encode(content);

  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (data: Uint8Array | string) => {
    const bytes = typeof data === "string" ? enc.encode(data) : data;
    chunks.push(bytes);
    length += bytes.length;
  };
  const begin = (id: number) => {
    offsets[id] = length;
    push(`${id} 0 obj\n`);
  };

  push("%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n");
  begin(1);
  push("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  begin(2);
  push("<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");
  begin(3);
  push(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(pw)} ${num(ph)}] /Contents 4 0 R ` +
      `/Resources << /XObject << /Im0 5 0 R >> >> >>\nendobj\n`,
  );
  begin(4);
  push(`<< /Length ${contentBytes.length} >>\nstream\n`);
  push(contentBytes);
  push("\nendstream\nendobj\n");
  begin(5);
  push(
    `<< /Type /XObject /Subtype /Image /Width ${input.imageWidth} /Height ${input.imageHeight} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${input.jpeg.length} >>\nstream\n`,
  );
  push(input.jpeg);
  push("\nendstream\nendobj\n");

  const xref = length;
  push(`xref\n0 6\n0000000000 65535 f \n`);
  for (let id = 1; id <= 5; id++) push(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}
