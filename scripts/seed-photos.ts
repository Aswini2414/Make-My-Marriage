// npm run db:seed-photos [-- --storage 85] [-- --clear]
// Adds about 60 generated photos to the sample wedding (run db:seed first), so the Photos page
// has something to show. The pictures are really uploaded to the DEVELOPMENT bucket through the
// same signed upload links the app uses, so the bucket settings in .env.local are needed.
//   --storage <percent>  also sets "storage used" to that share of the cap, to see the notice
//   --clear              removes every photo of the sample wedding (and their stored files)
// Refuses to run when NODE_ENV=production, and against any database whose name doesn't end in
// "_dev". Sample uploader names include one with HTML in it, to check it shows as plain text.
import { createCanvas } from "@napi-rs/canvas";
import { randomBytes } from "node:crypto";
import mongoose, { Types } from "mongoose";
import { connectDb } from "@/lib/db";
import { storageCapBytes } from "@/lib/env";
import "@/lib/models";
import { createUploadUrl, deleteObject } from "@/lib/storage";
import { Event } from "@/modules/events/model";
import { FileRecord } from "@/modules/files/model";
import { buildKey } from "@/modules/files/keys";
import { Photo } from "@/modules/photos/model";
import { ensureQrCodes } from "@/modules/qr/service";
import { QrCode } from "@/modules/qr/model";
import { Wedding } from "@/modules/weddings/model";

const SLUG = "radha-krishna";
const COUNT = 60;
const NAMES = [
  "Meera Iyer",
  "Ananya Sharma",
  "Rahul Verma",
  "Kiran",
  "Priya & Dev",
  "Suresh Uncle",
  "Lakshmi",
  "<img src=x onerror=alert(1)> Guest",
  undefined,
  undefined,
];
const SIZES: [number, number][] = [
  [1200, 800],
  [800, 1200],
  [1000, 1000],
  [1200, 900],
  [900, 1200],
];
const HUES = [18, 42, 280, 330, 150, 200, 8, 260];

function jpeg(width: number, height: number, label: string, hue: number): Buffer {
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, width, height);
  g.addColorStop(0, `hsl(${hue} 55% 70%)`);
  g.addColorStop(1, `hsl(${(hue + 40) % 360} 50% 45%)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = `${Math.round(Math.min(width, height) / 6)}px sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText(label, width / 2, height / 2);
  return canvas.toBuffer("image/jpeg", 80);
}

async function put(key: string, body: Buffer) {
  const { url, headers } = await createUploadUrl(key, "image/jpeg");
  const res = await fetch(url, { method: "PUT", headers, body: new Uint8Array(body) });
  if (!res.ok) throw new Error(`Upload failed (${res.status}). Check the storage settings.`);
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed: NODE_ENV is production. This is for development only.");
  }
  const conn = await connectDb();
  const dbName = conn.connection.name;
  if (!dbName.endsWith("_dev")) {
    throw new Error(`Refusing to seed "${dbName}". Point MONGODB_URI at mmm_dev.`);
  }
  const wedding = await Wedding.findOne({ slug: SLUG });
  if (!wedding) throw new Error("The sample wedding is missing. Run npm run db:seed first.");
  const wid = wedding._id;
  const args = process.argv.slice(2);
  // Check the flag before anything is removed: a forgotten value must fail, not quietly do nothing.
  if (args.includes("--storage")) {
    const v = Number(args[args.indexOf("--storage") + 1]);
    if (!Number.isFinite(v) || v < 1 || v > 100) {
      throw new Error("--storage needs a percentage from 1 to 100, for example: --storage 85");
    }
  }

  // Remove what is there (always for --clear; before adding, so running twice doesn't double up).
  const old = await FileRecord.find({ weddingId: wid, purpose: { $in: ["photo", "photo-thumb"] } });
  for (const f of old) await deleteObject(f.objectKey).catch(() => {});
  await FileRecord.deleteMany({ _id: { $in: old.map((f) => f._id) } });
  await Photo.deleteMany({ weddingId: wid });
  await Wedding.updateOne({ _id: wid }, { storageUsedBytes: 0 });
  if (args.includes("--clear")) {
    console.log(`Cleared the sample photos of ${dbName}.`);
    return;
  }

  await ensureQrCodes(wid);
  const events = await Event.find({ weddingId: wid }).sort({ date: 1, time: 1 }).lean();
  const codes = await QrCode.find({ weddingId: wid }).lean();
  const whole = codes.find((c) => !c.eventId)!;
  const codeOf = (eventId?: Types.ObjectId) =>
    (eventId && codes.find((c) => String(c.eventId) === String(eventId))) || whole;
  const eventIds: (Types.ObjectId | undefined)[] = [...events.map((e) => e._id), undefined];

  let bytes = 0;
  const now = Date.now();
  for (let i = 0; i < COUNT; i++) {
    const [w, h] = SIZES[i % SIZES.length]!;
    const eventId = eventIds[i % eventIds.length];
    const name = NAMES[i % NAMES.length];
    const mainId = new Types.ObjectId();
    const thumbId = new Types.ObjectId();
    const label = `#${i + 1}`;
    const hue = HUES[i % HUES.length]!;
    const main = jpeg(w, h, label, hue);
    const thumb = jpeg(Math.round(w / 4), Math.round(h / 4), label, hue);
    const mainKey = buildKey(wid, "photo", mainId, "image/jpeg");
    const thumbKey = buildKey(wid, "photo-thumb", thumbId, "image/jpeg");
    await Promise.all([put(mainKey, main), put(thumbKey, thumb)]);
    const at = new Date(now - i * 47 * 60 * 1000);
    const file = (
      id: Types.ObjectId,
      purpose: "photo" | "photo-thumb",
      key: string,
      size: number,
    ) => ({
      _id: id,
      weddingId: wid,
      purpose,
      objectKey: key,
      contentType: "image/jpeg",
      sizeBytes: size,
      status: "ready" as const,
      confirmedAt: at,
      attachedAt: at,
    });
    await FileRecord.insertMany([
      file(mainId, "photo", mainKey, main.length),
      file(thumbId, "photo-thumb", thumbKey, thumb.length),
    ]);
    await Photo.create({
      weddingId: wid,
      ...(eventId ? { eventId } : {}),
      qrCodeId: codeOf(eventId)._id,
      publicKey: randomBytes(18).toString("base64url"),
      fileId: mainId,
      thumbFileId: thumbId,
      width: w,
      height: h,
      ...(name ? { uploaderName: name } : {}),
      hidden: i % 9 === 4,
      createdAt: at,
      updatedAt: at,
    });
    bytes += main.length + thumb.length;
  }
  const cap = storageCapBytes();
  const pct = args.includes("--storage") ? Number(args[args.indexOf("--storage") + 1]) : undefined;
  const used = pct && pct > 0 ? Math.max(bytes, Math.round((cap * pct) / 100)) : bytes;
  await Wedding.updateOne({ _id: wid }, { storageUsedBytes: used });
  console.log(
    `Added ${COUNT} photos to ${dbName} (${Math.round(bytes / 1024)} KB), storage used ${Math.round((used / cap) * 100)}% of the cap.`,
  );
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
