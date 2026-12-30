import { cardFileName } from "./fileName";
import { buildPdf } from "./pdf";
import {
  type CardFonts,
  type CardSpec,
  type Ctx2D,
  drawCard,
  type Palette,
  PDF_IMAGE_SIZE,
  PNG_SIZE,
  qrMatrix,
} from "./render";

// Makes the card's file. Everything the browser provides comes in as `deps`, so a test can supply
// its own canvas. No server imports.

export type CardDeps = {
  /** A blank canvas of this size (the browser's, or a test's). */
  createCanvas: (width: number, height: number) => { ctx: Ctx2D; canvas: unknown };
  toPng: (canvas: unknown) => Promise<Uint8Array>;
  toJpeg: (canvas: unknown) => Promise<Uint8Array>;
  palette: Palette;
  fonts: CardFonts;
};

export type CardFile = { bytes: Uint8Array; fileName: string; mime: string };

/** "#17141c" as 0 to 1 red, green and blue. */
function rgbOf(hex: string): [number, number, number] {
  const h = hex.trim().replace("#", "");
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255) as [number, number, number];
}

export async function generateCard(
  kind: "png" | "pdf",
  spec: CardSpec,
  deps: CardDeps,
): Promise<CardFile> {
  const matrix = qrMatrix(spec.url);
  const fileName = cardFileName(spec, kind);
  if (kind === "png") {
    const { width, height } = PNG_SIZE;
    const { ctx, canvas } = deps.createCanvas(width, height);
    drawCard(ctx, width, height, spec, matrix, {
      palette: deps.palette,
      fonts: deps.fonts,
      withQr: true,
    });
    return { bytes: await deps.toPng(canvas), fileName, mime: "image/png" };
  }
  const { width, height } = PDF_IMAGE_SIZE;
  const { ctx, canvas } = deps.createCanvas(width, height);
  const placement = drawCard(ctx, width, height, spec, matrix, {
    palette: deps.palette,
    fonts: deps.fonts,
    withQr: false,
  });
  const bytes = buildPdf({
    jpeg: await deps.toJpeg(canvas),
    imageWidth: width,
    imageHeight: height,
    matrix,
    placement,
    rgb: rgbOf(deps.palette.ink),
  });
  return { bytes, fileName, mime: "application/pdf" };
}
