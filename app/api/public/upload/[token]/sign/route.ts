import { NextResponse } from "next/server";
import { parseBody } from "@/lib/api";
import { uploadRoute } from "@/modules/photos/http";
import { signSchema } from "@/modules/photos/schema";
import { signUploads } from "@/modules/photos/upload";

// Signed upload links for a batch of photos (an image and a thumbnail each).
export const POST = uploadRoute(async (req, token, ip) => {
  const input = await parseBody(req, signSchema);
  return NextResponse.json(await signUploads(token, ip, input));
});
