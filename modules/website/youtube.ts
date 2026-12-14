import { z } from "zod";

// YouTube links for the live stream of an event. No server-only imports: the Events page uses
// this file too. See "Wedding website" in docs/api-design.md.
//
// Only a link to ONE video is kept, and it is kept in one form, so the page can build the embed
// address itself and a saved value can never smuggle in another host, scheme or path.

export const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

const WATCH_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com"]);

export type YoutubeLink = { videoId: string; watchUrl: string; embedUrl: string };
export type YoutubeResult = ({ ok: true } & YoutubeLink) | { ok: false; message: string };

const NEED_HTTPS = "Enter a YouTube link that starts with https://.";
const NEED_VIDEO =
  "Enter a link to one YouTube video, such as https://www.youtube.com/watch?v=… or https://youtu.be/….";
const NO_PLAYLIST = "Playlist links can't be used. Open the live video and copy its link.";
const NO_CHANNEL = "Channel links can't be used. Open the live video and copy its link.";
const NO_EMBED_OR_SHORTS =
  "Embed and Shorts links can't be used. Open the video on YouTube and copy its normal link.";
const BAD_ID = "That link doesn't hold a valid YouTube video id.";

const MAX_LENGTH = 2000;

function link(videoId: string): YoutubeResult {
  return {
    ok: true,
    videoId,
    watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
    embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}`,
  };
}

const fail = (message: string): YoutubeResult => ({ ok: false, message });

/** Checks a pasted YouTube link and returns its video id, the normal watch link and the embed link. */
export function parseYoutubeLink(input: string): YoutubeResult {
  const raw = input.trim();
  if (!/^https:\/\//i.test(raw) || raw.length > MAX_LENGTH) return fail(NEED_HTTPS);
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return fail(NEED_HTTPS);
  }
  if (url.protocol !== "https:") return fail(NEED_HTTPS);
  if (url.username || url.password)
    return fail("A YouTube link can't hold a username or password.");
  if (url.port) return fail("A YouTube link can't name a port.");

  const host = url.hostname.toLowerCase();
  // "/a/b/" and "/a/b" are the same page.
  const segments = url.pathname.split("/").filter(Boolean);

  if (host === "youtu.be") {
    if (segments.length !== 1) return fail(NEED_VIDEO);
    return YOUTUBE_ID.test(segments[0]!) ? link(segments[0]!) : fail(BAD_ID);
  }
  if (!WATCH_HOSTS.has(host)) return fail("Only youtube.com and youtu.be links can be used.");

  const first = segments[0] ?? "";
  if (first === "watch" && segments.length === 1) {
    const ids = url.searchParams.getAll("v");
    if (ids.length === 0)
      return url.searchParams.has("list") ? fail(NO_PLAYLIST) : fail(NEED_VIDEO);
    if (ids.length > 1) return fail(NEED_VIDEO);
    return YOUTUBE_ID.test(ids[0]!) ? link(ids[0]!) : fail(BAD_ID);
  }
  if (first === "live" && segments.length === 2) {
    return YOUTUBE_ID.test(segments[1]!) ? link(segments[1]!) : fail(BAD_ID);
  }
  if (first === "playlist") return fail(NO_PLAYLIST);
  if (first === "embed" || first === "shorts") return fail(NO_EMBED_OR_SHORTS);
  if (first.startsWith("@") || ["channel", "c", "user", "live"].includes(first)) {
    return fail(NO_CHANNEL);
  }
  return fail(NEED_VIDEO);
}

/** The embed address for a saved link, or nothing if the saved value is not an accepted link. */
export function embedUrlFor(saved: string | undefined | null): string | undefined {
  if (!saved) return undefined;
  const parsed = parseYoutubeLink(saved);
  return parsed.ok ? parsed.embedUrl : undefined;
}

/** A Zod string that must be an accepted link, and becomes its normal watch link. */
export const youtubeLinkField = z
  .string({ error: NEED_HTTPS })
  .trim()
  .transform((value, ctx) => {
    const parsed = parseYoutubeLink(value);
    if (parsed.ok) return parsed.watchUrl;
    ctx.addIssue({ code: "custom", message: parsed.message });
    return z.NEVER;
  });
