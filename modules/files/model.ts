import "server-only";
import { type InferSchemaType, type Model, model, models, Schema } from "mongoose";
import { MAX_FILE_BYTES, MAX_FILE_NAME, PURPOSES } from "./schema";

// files. See "files" in docs/database-design.md. Only details live here; the bytes are in storage.

export const FILE_STATUSES = ["pending", "ready"] as const;

const fileSchema = new Schema(
  {
    weddingId: { type: Schema.Types.ObjectId, ref: "Wedding", required: true },
    purpose: { type: String, enum: PURPOSES, required: true },
    objectKey: { type: String, required: true },
    contentType: { type: String, required: true },
    sizeBytes: {
      type: Number,
      required: true,
      min: 1,
      max: MAX_FILE_BYTES,
      validate: { validator: Number.isInteger, message: "Whole bytes" },
    },
    status: { type: String, enum: FILE_STATUSES, required: true, default: "pending" },
    // Missing for a photo a guest uploaded through a QR code: guests have no account.
    uploadedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: function (this: { purpose?: string }) {
        return this.purpose !== "photo" && this.purpose !== "photo-thumb";
      },
    },
    originalName: { type: String, maxlength: MAX_FILE_NAME },
    confirmedAt: { type: Date },
    // Set when an expense takes a receipt, or the website takes a cover photo. See "attachFile"
    // in service.ts.
    attachedAt: { type: Date },
    // Set when storage refused to delete the object. The cleanup retries these.
    deleteFailedAt: { type: Date },
  },
  { timestamps: true, collection: "files" },
);
fileSchema.index({ weddingId: 1, _id: 1 });
fileSchema.index({ objectKey: 1 }, { unique: true });
fileSchema.index({ status: 1, createdAt: 1 });

export type FileAttrs = InferSchemaType<typeof fileSchema>;
export const FileRecord =
  (models.FileRecord as Model<FileAttrs>) ?? model<FileAttrs>("FileRecord", fileSchema);
