import { NextResponse } from "next/server";
import { parseBody } from "@/lib/api";
import { uploadRoute } from "@/modules/photos/http";
import { confirmSchema } from "@/modules/photos/schema";
import { confirmUploads } from "@/modules/photos/upload";

// Checks what arrived in storage and saves the photos. Safe to repeat.
export const POST = uploadRoute(async (req, token, ip) => {
  const input = await parseBody(req, confirmSchema);
  return NextResponse.json(await confirmUploads(token, ip, input));
});
