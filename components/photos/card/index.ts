import { type CardDeps, generateCard } from "./generate";
import type { CardSpec } from "./render";

// The browser side of the printable card: real canvas, the page's own colours and fonts, and the
// download. This whole folder is loaded with import() the first time "Download card" is used.

const TOKENS = {
  card: "--color-surface",
  ink: "--color-ink",
  inkSecondary: "--color-ink-secondary",
  accent: "--color-champagne-deep",
  border: "--color-border",
} as const;

export class CardFontsError extends Error {}

/** The first family in a font stack, such as "'__Instrument_Serif_1a2b3c', fallback" */
const firstFamily = (stack: string) => stack.split(",")[0]!.trim();

/** Loads the fonts the card uses and returns their names. Throws rather than draw with a stand-in. */
async function loadFonts() {
  const css = getComputedStyle(document.documentElement);
  const display = firstFamily(css.getPropertyValue("--font-instrument-serif"));
  const body = firstFamily(css.getPropertyValue("--font-inter"));
  if (!display || !body) throw new CardFontsError("The page's fonts are not available.");
  const wanted = [
    `400 48px ${display}`,
    `italic 400 48px ${display}`,
    `400 48px ${body}`,
    `500 48px ${body}`,
  ];
  await Promise.all(wanted.map((f) => document.fonts.load(f)));
  await document.fonts.ready;
  if (!wanted.every((f) => document.fonts.check(f))) {
    throw new CardFontsError("The page's fonts have not loaded yet.");
  }
  return { display, body };
}

function palette() {
  const css = getComputedStyle(document.documentElement);
  const read = (name: string) => css.getPropertyValue(name).trim();
  return Object.fromEntries(Object.entries(TOKENS).map(([k, v]) => [k, read(v)])) as {
    card: string;
    ink: string;
    inkSecondary: string;
    accent: string;
    border: string;
  };
}

const toBytes = async (blob: Blob | null) => {
  if (!blob) throw new Error("The canvas could not be saved.");
  return new Uint8Array(await blob.arrayBuffer());
};

function browserDeps(fonts: { display: string; body: string }): CardDeps {
  return {
    createCanvas: (width, height) => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("No canvas");
      return { ctx, canvas };
    },
    toPng: (c) =>
      new Promise((ok, no) =>
        (c as HTMLCanvasElement).toBlob((b) => toBytes(b).then(ok, no), "image/png"),
      ),
    toJpeg: (c) =>
      new Promise((ok, no) =>
        (c as HTMLCanvasElement).toBlob((b) => toBytes(b).then(ok, no), "image/jpeg", 0.92),
      ),
    palette: palette(),
    fonts,
  };
}

/** Makes the card and has the browser save it. Resolves with the file name. */
export async function downloadCard(kind: "png" | "pdf", spec: CardSpec): Promise<string> {
  const fonts = await loadFonts();
  const file = await generateCard(kind, spec, browserDeps(fonts));
  const url = URL.createObjectURL(new Blob([file.bytes as BlobPart], { type: file.mime }));
  const link = document.createElement("a");
  link.href = url;
  link.download = file.fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return file.fileName;
}
