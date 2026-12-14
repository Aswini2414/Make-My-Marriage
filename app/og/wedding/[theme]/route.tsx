import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { THEMES, type Theme } from "@/modules/weddings/schema";
import { lookFor } from "@/modules/website/themes";

// The link preview image for a wedding website without a cover photo: one per theme, built once.
// It names nobody and reads no data, so it says nothing about any wedding.
export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = () => THEMES.map((theme) => ({ theme }));

export async function GET(_req: Request, ctx: { params: Promise<{ theme: string }> }) {
  const { palette } = lookFor((await ctx.params).theme as Theme);
  const serif = await readFile(join(process.cwd(), "assets/og-fonts/cormorant-invite-italic.ttf"));
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        padding: 32,
        backgroundColor: palette.page,
      }}
    >
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          border: `2px solid ${palette.accent}`,
          color: palette.text,
          fontFamily: "Cormorant",
          fontStyle: "italic",
        }}
      >
        <svg width="140" height="98" viewBox="0 0 40 28" fill="none" stroke={palette.accent}>
          <path d="M20 4c-4 7-4 14 0 18 4-4 4-11 0-18Z" />
          <path d="M20 22c-7-2-11-8-10-14 4 3 7 8 10 14Z" />
          <path d="M20 22c7-2 11-8 10-14-4 3-7 8-10 14Z" />
          <path d="M20 23c-9 0-15-4-16-9 5 2 11 5 16 9Zm0 0c9 0 15-4 16-9-5 2-11 5-16 9Z" />
        </svg>
        <div style={{ display: "flex", marginTop: 40, fontSize: 68 }}>
          We would love to celebrate with you
        </div>
      </div>
    </div>,
    { width: 1200, height: 630, fonts: [{ name: "Cormorant", data: serif, style: "italic" }] },
  );
}
