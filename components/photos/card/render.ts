import QRCode from "qrcode";

// Draws the printable photo QR card. It knows nothing about the page: it draws onto any 2D
// context (the browser's canvas, or a test's), so the same code makes the PNG and the PDF image.
// No server imports.

/** The few canvas calls the card needs (the browser and @napi-rs/canvas both have them). */
export type Ctx2D = {
  fillStyle: string | CanvasGradient | CanvasPattern;
  strokeStyle: string | CanvasGradient | CanvasPattern;
  lineWidth: number;
  font: string;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
  fillRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void;
  measureText(text: string): { width: number };
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  arcTo(x1: number, y1: number, x2: number, y2: number, r: number): void;
  closePath(): void;
  fill(): void;
  stroke(): void;
};

export type CardSpec = {
  bride: string;
  groom: string;
  /** The event's name, or null for the whole-wedding card (no event line). */
  event: string | null;
  /** The full upload address the QR holds. */
  url: string;
};

/** Colours, read from the @theme tokens in the browser. */
export type Palette = {
  card: string;
  ink: string;
  inkSecondary: string;
  accent: string;
  border: string;
};

/** CSS font-family values (next/font gives the real family names in the browser). */
export type CardFonts = { display: string; body: string };

/** The PNG size, and the A5 page at 300 dpi for the PDF. */
export const PNG_SIZE = { width: 1080, height: 1620 } as const;
export const PDF_IMAGE_SIZE = { width: 1748, height: 2480 } as const;

/** Modules of white around the code. The standard asks for at least 4. */
export const QUIET_MODULES = 4;

export type QrMatrix = { size: number; dark: (row: number, col: number) => boolean };

/** The code for a web address, error correction Q (about a quarter can be damaged). */
export function qrMatrix(url: string): QrMatrix {
  const { modules } = QRCode.create(url, { errorCorrectionLevel: "Q" });
  return { size: modules.size, dark: (row, col) => !!modules.get(row, col) };
}

/** Where the code sits on the card, in pixels: the top-left of its quiet zone and the module size. */
export type QrPlacement = { x: number; y: number; scale: number; modules: number };

const px = Math.round;

function roundedRect(ctx: Ctx2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Letter-spaced text, drawn one letter at a time so every browser spaces it the same. */
function spaced(ctx: Ctx2D, text: string, cx: number, y: number, gap: number) {
  const widths = [...text].map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + gap * (widths.length - 1);
  let x = cx - total / 2;
  ctx.textAlign = "left";
  [...text].forEach((ch, i) => {
    ctx.fillText(ch, x, y);
    x += widths[i]! + gap;
  });
  ctx.textAlign = "center";
}

/**
 * Draws the card over the whole canvas. With `withQr: false` the code's place is left white and
 * returned, for the PDF, which draws the code itself as vector shapes.
 */
export function drawCard(
  ctx: Ctx2D,
  width: number,
  height: number,
  spec: CardSpec,
  matrix: QrMatrix,
  look: { palette: Palette; fonts: CardFonts; withQr: boolean },
): QrPlacement {
  const { palette: c, fonts, withQr } = look;
  const u = width / 1080;
  ctx.fillStyle = c.card;
  ctx.fillRect(0, 0, width, height);
  // A hairline frame inside the edge.
  ctx.strokeStyle = c.border;
  ctx.lineWidth = Math.max(1, 2 * u);
  roundedRect(ctx, 28 * u, 28 * u, width - 56 * u, height - 56 * u, 28 * u);
  ctx.stroke();

  // The code: whole modules, so its edges are crisp. The quiet zone is part of its size.
  const total = matrix.size + QUIET_MODULES * 2;
  const scale = Math.max(2, Math.floor((600 * u) / total));
  const qrSize = scale * total;
  const boxPad = 24 * u;
  const boxSize = qrSize + boxPad * 2;

  const hasEvent = !!spec.event;
  const blockHeight =
    30 * u +
    40 * u +
    112 * u +
    (hasEvent ? 26 * u + 52 * u : 0) +
    64 * u +
    boxSize +
    64 * u +
    46 * u +
    16 * u +
    34 * u +
    34 * u;
  let y = Math.max(60 * u, (height - blockHeight) / 2 - height * 0.01);
  const cx = width / 2;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "center";

  // "MAKE MY MARRIAGE"
  y += 30 * u;
  ctx.fillStyle = c.accent;
  ctx.font = `500 ${px(26 * u)}px ${fonts.body}`;
  spaced(ctx, "MAKE MY MARRIAGE", cx, y - 4 * u, 5 * u);
  y += 40 * u;

  // The couple's names, the second one in italics, shrunk to fit the card.
  const maxNames = width - 160 * u;
  const first = `${spec.bride} & `;
  const nameFont = (size: number, italic: boolean) =>
    `${italic ? "italic " : ""}400 ${px(size)}px ${fonts.display}`;
  let size = 112 * u;
  const measure = (s: number) => {
    ctx.font = nameFont(s, false);
    const a = ctx.measureText(first).width;
    ctx.font = nameFont(s, true);
    return a + ctx.measureText(spec.groom).width;
  };
  const natural = measure(size);
  if (natural > maxNames) size = Math.max(40 * u, size * (maxNames / natural));
  ctx.font = nameFont(size, false);
  const firstWidth = ctx.measureText(first).width;
  ctx.font = nameFont(size, true);
  const secondWidth = ctx.measureText(spec.groom).width;
  const left = cx - (firstWidth + secondWidth) / 2;
  y += 112 * u - 22 * u;
  ctx.textAlign = "left";
  ctx.fillStyle = c.ink;
  ctx.font = nameFont(size, false);
  ctx.fillText(first, left, y);
  ctx.font = nameFont(size, true);
  ctx.fillText(spec.groom, left + firstWidth, y);
  ctx.textAlign = "center";
  y += 22 * u;

  if (spec.event) {
    y += 26 * u + 40 * u;
    ctx.fillStyle = c.inkSecondary;
    let eventSize = 52 * u;
    ctx.font = `400 ${px(eventSize)}px ${fonts.display}`;
    const w = ctx.measureText(spec.event).width;
    if (w > maxNames) {
      eventSize = Math.max(28 * u, eventSize * (maxNames / w));
      ctx.font = `400 ${px(eventSize)}px ${fonts.display}`;
    }
    ctx.fillText(spec.event, cx, y);
    y += 12 * u;
  }

  // The code's white box with a hairline border.
  y += 64 * u;
  const boxX = px(cx - boxSize / 2);
  const boxY = px(y);
  ctx.fillStyle = c.card;
  roundedRect(ctx, boxX, boxY, px(boxSize), px(boxSize), 24 * u);
  ctx.fill();
  ctx.strokeStyle = c.border;
  ctx.lineWidth = Math.max(1, 2 * u);
  ctx.stroke();
  const qrX = px(boxX + (px(boxSize) - qrSize) / 2);
  const qrY = px(boxY + (px(boxSize) - qrSize) / 2);
  if (withQr) {
    ctx.fillStyle = c.ink;
    for (let row = 0; row < matrix.size; row++) {
      for (let col = 0; col < matrix.size; col++) {
        if (matrix.dark(row, col)) {
          ctx.fillRect(
            qrX + (col + QUIET_MODULES) * scale,
            qrY + (row + QUIET_MODULES) * scale,
            scale,
            scale,
          );
        }
      }
    }
  }
  y = boxY + px(boxSize) + 64 * u + 34 * u;

  ctx.fillStyle = c.ink;
  ctx.font = `500 ${px(46 * u)}px ${fonts.body}`;
  ctx.fillText("Scan to share your photos", cx, y);
  y += 16 * u + 34 * u;
  ctx.fillStyle = c.inkSecondary;
  ctx.font = `400 ${px(34 * u)}px ${fonts.body}`;
  ctx.fillText("No login needed", cx, y - 4 * u);

  return { x: qrX, y: qrY, scale, modules: total };
}
