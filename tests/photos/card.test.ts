import { createCanvas, GlobalFonts, loadImage } from "@napi-rs/canvas";
import jsQR from "jsqr";
import { beforeAll, describe, expect, it } from "vitest";
import { cardFileName, slugPart } from "@/components/photos/card/fileName";
import { type CardDeps, generateCard } from "@/components/photos/card/generate";
import { A5_POINTS } from "@/components/photos/card/pdf";
import {
  type CardSpec,
  type Ctx2D,
  drawCard,
  PNG_SIZE,
  qrMatrix,
  QUIET_MODULES,
} from "@/components/photos/card/render";

// The printable card, drawn with a real canvas (@napi-rs/canvas) and read back with a QR decoder.

const URL_HAIR = "https://makemymarriage.example/u/Zp3k9Vb2Xc7Lm1Qa5Rt8Ye4Uw6Io0NhGsDfJaKlPoIu";
const palette = {
  card: "#ffffff",
  ink: "#17141c",
  inkSecondary: "#6b6474",
  accent: "#8b6b3e",
  border: "#e4dee8",
};
const fonts = { display: "Instrument Serif Test", body: "Inter Test" };

beforeAll(() => {
  GlobalFonts.registerFromPath("assets/fonts/instrument-serif-400.woff2", "Instrument Serif Test");
  GlobalFonts.registerFromPath("assets/fonts/inter-variable.woff2", "Inter Test");
});

type Bitmap = { toBuffer(mime: string, quality?: number): Buffer };

const deps: CardDeps = {
  createCanvas: (w, h) => {
    const canvas = createCanvas(w, h);
    return { canvas, ctx: canvas.getContext("2d") as unknown as Ctx2D };
  },
  toPng: async (c) => new Uint8Array((c as Bitmap).toBuffer("image/png")),
  toJpeg: async (c) => new Uint8Array((c as Bitmap).toBuffer("image/jpeg", 92)),
  palette,
  fonts,
};

const spec = (over: Partial<CardSpec> = {}): CardSpec => ({
  bride: "Radha",
  groom: "Krishna",
  event: "Sangeet",
  url: URL_HAIR,
  ...over,
});

/** Reads a QR code out of an RGBA picture. */
function decode(rgba: Uint8ClampedArray, width: number, height: number) {
  return jsQR(rgba, width, height)?.data ?? null;
}

describe("the printable card", () => {
  it("holds a QR code that decodes to the upload address (PNG, 1080 x 1620)", async () => {
    const file = await generateCard("png", spec(), deps);
    expect(file.mime).toBe("image/png");
    const view = new DataView(file.bytes.buffer, file.bytes.byteOffset);
    expect(view.getUint32(0)).toBe(0x89504e47);
    expect(view.getUint32(16)).toBe(PNG_SIZE.width);
    expect(view.getUint32(20)).toBe(PNG_SIZE.height);
    const image = await loadImage(Buffer.from(file.bytes));
    const canvas = createCanvas(image.width, image.height);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(image, 0, 0);
    const { data } = ctx.getImageData(0, 0, image.width, image.height);
    expect(decode(data, image.width, image.height)).toBe(URL_HAIR);
  });

  it("decodes for the whole-wedding card as well, and for a long address", async () => {
    const long = `${URL_HAIR}?x=${"a".repeat(60)}`;
    for (const s of [
      spec({ event: null }),
      spec({ url: long, event: "A very long event name that goes on" }),
    ]) {
      const file = await generateCard("png", s, deps);
      const image = await loadImage(Buffer.from(file.bytes));
      const ctx = createCanvas(image.width, image.height).getContext("2d");
      ctx.drawImage(image, 0, 0);
      expect(
        decode(ctx.getImageData(0, 0, image.width, image.height).data, image.width, image.height),
      ).toBe(s.url);
    }
  });

  it("leaves at least 4 modules of white around the code", () => {
    const matrix = qrMatrix(URL_HAIR);
    const calls: { text: string }[] = [];
    const fills: [number, number, number, number][] = [];
    const ctx = new Proxy(
      {},
      {
        get: (_t, name) => {
          if (name === "measureText") return (t: string) => ({ width: t.length * 10 });
          if (name === "fillText") return (text: string) => calls.push({ text });
          if (name === "fillRect") return (...a: [number, number, number, number]) => fills.push(a);
          return () => {};
        },
        set: () => true,
      },
    ) as unknown as Ctx2D;
    const place = drawCard(ctx, 1080, 1620, spec(), matrix, { palette, fonts, withQr: true });
    expect(QUIET_MODULES).toBeGreaterThanOrEqual(4);
    expect(place.modules).toBe(matrix.size + QUIET_MODULES * 2);
    // No dark module is drawn inside the quiet zone.
    const lo = place.x + QUIET_MODULES * place.scale;
    const hi = place.x + (place.modules - QUIET_MODULES) * place.scale;
    for (const [x, y, w] of fills.slice(2)) {
      expect(w).toBe(place.scale);
      expect(x).toBeGreaterThanOrEqual(lo);
      expect(x + w).toBeLessThanOrEqual(hi);
      expect(y).toBeGreaterThanOrEqual(place.y + QUIET_MODULES * place.scale);
    }
  });

  it("has an event line only when there is an event, and always the two sentences", () => {
    const texts = (event: string | null) => {
      const out: string[] = [];
      const ctx = new Proxy(
        {},
        {
          get: (_t, name) => {
            if (name === "measureText") return (t: string) => ({ width: t.length * 10 });
            if (name === "fillText") return (text: string) => out.push(text);
            return () => {};
          },
          set: () => true,
        },
      ) as unknown as Ctx2D;
      drawCard(ctx, 1080, 1620, spec({ event }), qrMatrix(URL_HAIR), {
        palette,
        fonts,
        withQr: true,
      });
      return out.join("|");
    };
    expect(texts("Sangeet")).toContain("Sangeet");
    expect(texts(null)).not.toContain("Sangeet");
    for (const t of [texts("Sangeet"), texts(null)]) {
      expect(t).toContain("Scan to share your photos");
      expect(t).toContain("No login needed");
    }
  });

  it("makes an A5 PDF whose vector QR code also decodes to the upload address", async () => {
    const file = await generateCard("pdf", spec(), deps);
    expect(file.mime).toBe("application/pdf");
    const text = Buffer.from(file.bytes).toString("latin1");
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text.match(/\/Type \/Page\b/g)).toHaveLength(1);
    expect(text).toContain(`/MediaBox [0 0 ${A5_POINTS.width} ${A5_POINTS.height}]`);
    expect(text).toContain("/Filter /DCTDecode");
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    // The xref offsets point at the objects.
    const start = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(start, start + 4)).toBe("xref");
    const offsets = [...text.slice(start).matchAll(/(\d{10}) 00000 n/g)].map((m) => Number(m[1]));
    offsets.forEach((o, i) => expect(text.slice(o, o + 8)).toBe(`${i + 1} 0 obj\n`));
    // Read the rectangles back into a picture (3 pixels to a point) and decode it.
    const k = 3;
    const w = Math.ceil(A5_POINTS.width * k);
    const h = Math.ceil(A5_POINTS.height * k);
    const canvas = createCanvas(w, h);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#000";
    const rects = [...text.matchAll(/^([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+) re$/gm)];
    expect(rects.length).toBeGreaterThan(100);
    for (const m of rects) {
      const [x, y, rw, rh] = [m[1], m[2], m[3], m[4]].map(Number) as [
        number,
        number,
        number,
        number,
      ];
      ctx.fillRect(
        Math.round(x * k),
        Math.round(h - (y + rh) * k),
        Math.max(1, Math.round(rw * k)),
        Math.max(1, Math.round(rh * k)),
      );
    }
    expect(decode(ctx.getImageData(0, 0, w, h).data, w, h)).toBe(URL_HAIR);
  });
});

describe("file names", () => {
  it("are lower case, plain letters and digits, and end in photo-qr", () => {
    expect(cardFileName({ bride: "Radha", groom: "Krishna", event: "Sangeet" }, "png")).toBe(
      "radha-krishna-sangeet-photo-qr.png",
    );
    expect(cardFileName({ bride: "Radha", groom: "Krishna", event: null }, "pdf")).toBe(
      "radha-krishna-photo-qr.pdf",
    );
  });

  it("drop path characters, accents and other scripts", () => {
    const name = cardFileName(
      { bride: "../Zoë O'Neil", groom: "Ṛṣi/\\Ram", event: "Haldi <b>&</b> Mehendi!" },
      "png",
    );
    expect(name).toMatch(/^[a-z0-9-]+\.png$/);
    expect(name).not.toContain("..");
    expect(cardFileName({ bride: "రాధ", groom: "కృష్ణ", event: null }, "png")).toBe(
      "wedding-photo-qr.png",
    );
  });

  it("are capped in length", () => {
    expect(slugPart("a".repeat(200)).length).toBeLessThanOrEqual(40);
  });
});
