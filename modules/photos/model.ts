import "server-only";
import { type InferSchemaType, type Model, model, models, Schema } from "mongoose";

// photos. See "photos" in docs/database-design.md. The pictures are two `files` records (the
// image and its thumbnail); this document ties them to the wedding, the event and the QR code.
// No IP address and no browser details are stored.

export const UPLOADER_NAME_MAX = 60;

const photoSchema = new Schema(
  {
    weddingId: { type: Schema.Types.ObjectId, ref: "Wedding", required: true },
    // Empty for a whole-wedding upload that chose no event.
    eventId: { type: Schema.Types.ObjectId, ref: "Event" },
    // Kept even if the code is later deleted.
    qrCodeId: { type: Schema.Types.ObjectId, ref: "QrCode", required: true },
    // Random, used in public image addresses. Never derived from an id.
    publicKey: { type: String, required: true, minlength: 24, maxlength: 24 },
    fileId: { type: Schema.Types.ObjectId, ref: "FileRecord", required: true },
    thumbFileId: { type: Schema.Types.ObjectId, ref: "FileRecord", required: true },
    width: { type: Number, required: true, min: 1, max: 10000, validate: Number.isInteger },
    height: { type: Number, required: true, min: 1, max: 10000, validate: Number.isInteger },
    uploaderName: { type: String, maxlength: 240 },
    hidden: { type: Boolean, required: true, default: false },
  },
  { timestamps: true, collection: "photos" },
);
photoSchema.index({ weddingId: 1, createdAt: -1 });
photoSchema.index({ weddingId: 1, eventId: 1, createdAt: -1 });
photoSchema.index({ publicKey: 1 }, { unique: true });
photoSchema.index({ fileId: 1 }, { unique: true });
photoSchema.index({ thumbFileId: 1 }, { unique: true });

export type PhotoAttrs = InferSchemaType<typeof photoSchema>;
export const Photo = (models.Photo as Model<PhotoAttrs>) ?? model<PhotoAttrs>("Photo", photoSchema);
