import { NextResponse } from "next/server";
import { uploadRoute } from "@/modules/photos/http";
import { getUploadInfo } from "@/modules/photos/upload";

// Public: no login. The token in the path is the only credential. Never log it.
export const GET = uploadRoute(async (_req, token, ip) =>
  NextResponse.json(await getUploadInfo(token, ip)),
);
