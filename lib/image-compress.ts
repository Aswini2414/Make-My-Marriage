// Shrinks a photo in the browser before it is uploaded. Receipts use it now; guest photos will in
// Phase 8. Drawing onto a canvas and re-encoding applies the camera's orientation and drops the
// metadata (location, device and so on). No server imports.

export const MAX_EDGE = 1600;
export const TARGET_BYTES = 500 * 1024;
/** The server's own limit. A photo still over it after compression is refused. */
export const HARD_LIMIT_BYTES = 5 * 1024 * 1024;
/** Tried in order until the result is under the target. */
export const QUALITIES = [0.8, 0.65, 0.5] as const;

export const UNREADABLE_MESSAGE =
  "We couldn't read that photo. Try a JPG or PNG, or take a new photo.";
export const TOO_LARGE_MESSAGE = "That photo is still over 5 MB after shrinking. Try another one.";

export class ImageError extends Error {
  constructor(
    readonly kind: "unreadable" | "too-large",
    message: string,
  ) {
    super(message);
    this.name = "ImageError";
  }
}

/** How hard a photo is shrunk. Receipts use the defaults; the cover photo keeps more detail. */
export type Compression = { maxEdge: number; targetBytes: number; qualities: readonly number[] };

export const RECEIPT_COMPRESSION: Compression = {
  maxEdge: MAX_EDGE,
  targetBytes: TARGET_BYTES,
  qualities: QUALITIES,
};

/** A wide hero image: long edge 2000 px, JPEG about 0.85, aiming under 1.5 MB. */
export const COVER_COMPRESSION: Compression = {
  maxEdge: 2000,
  targetBytes: 1.5 * 1024 * 1024,
  qualities: [0.85, 0.75, 0.65, 0.5],
};

export type DecodedImage = { width: number; height: number; close?: () => void };

/** The browser parts, replaceable so the rules can be tested without a real canvas. */
export type ImageTools = {
  decode: (file: Blob) => Promise<DecodedImage>;
  encode: (image: DecodedImage, width: number, height: number, quality: number) => Promise<Blob>;
};

export const browserTools: ImageTools = {
  decode: (file) => createImageBitmap(file, { imageOrientation: "from-image" }),
  encode: (image, width, height, quality) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return Promise.reject(new Error("No canvas"));
    // JPEG has no transparency: without this a see-through PNG would turn black.
    context.fillStyle = "white";
    context.fillRect(0, 0, width, height);
    context.drawImage(image as ImageBitmap, 0, 0, width, height);
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("Not encoded"))),
        "image/jpeg",
        quality,
      );
    });
  },
};

/** The size that fits the long edge into `max`, keeping the shape. Never enlarges. */
export function fitWithin(width: number, height: number, max = MAX_EDGE) {
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export async function compressImage(
  file: Blob,
  tools: ImageTools = browserTools,
  options: Compression = RECEIPT_COMPRESSION,
): Promise<Blob> {
  let image: DecodedImage;
  try {
    image = await tools.decode(file);
  } catch {
    throw new ImageError("unreadable", UNREADABLE_MESSAGE);
  }
  try {
    if (!image.width || !image.height) throw new ImageError("unreadable", UNREADABLE_MESSAGE);
    const { width, height } = fitWithin(image.width, image.height, options.maxEdge);
    let result: Blob | undefined;
    for (const quality of options.qualities) {
      result = await tools.encode(image, width, height, quality);
      if (result.size <= options.targetBytes) break;
    }
    if (!result || result.size === 0) throw new ImageError("unreadable", UNREADABLE_MESSAGE);
    if (result.size > HARD_LIMIT_BYTES) throw new ImageError("too-large", TOO_LARGE_MESSAGE);
    return result;
  } catch (err) {
    if (err instanceof ImageError) throw err;
    // A photo the browser can open but not redraw (very large, or out of memory).
    throw new ImageError("unreadable", UNREADABLE_MESSAGE);
  } finally {
    image.close?.();
  }
}
