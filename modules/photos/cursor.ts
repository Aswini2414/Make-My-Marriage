import "server-only";
import { Types } from "mongoose";
import { ApiError } from "@/lib/errors";

// An opaque cursor for "newest first" lists: the last item's createdAt and _id, so the next page
// continues exactly after it however many photos arrive meanwhile.

export type Cursor = { t: number; id: string };

export function encodeCursor(item: { createdAt: Date; _id: Types.ObjectId }): string {
  const c: Cursor = { t: item.createdAt.getTime(), id: String(item._id) };
  return Buffer.from(JSON.stringify(c)).toString("base64url");
}

/** The filter that continues after the cursor, or {} for the first page. A bad cursor is a 400. */
export function afterCursor(raw: string | undefined): Record<string, unknown> {
  if (!raw) return {};
  try {
    const c = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Cursor;
    if (!Number.isFinite(c.t) || !/^[0-9a-f]{24}$/i.test(c.id)) throw new Error("bad");
    const at = new Date(c.t);
    const id = new Types.ObjectId(c.id);
    return { $or: [{ createdAt: { $lt: at } }, { createdAt: at, _id: { $lt: id } }] };
  } catch {
    throw new ApiError("VALIDATION_FAILED", undefined, {
      fields: { cursor: "That page link is no longer valid." },
    });
  }
}
