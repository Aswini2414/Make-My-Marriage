import { describe, expect, it } from "vitest";
import { embedUrlFor, parseYoutubeLink, youtubeLinkField } from "@/modules/website/youtube";

const ID = "jfKfPfyJRdk";
const WATCH = `https://www.youtube.com/watch?v=${ID}`;
const EMBED = `https://www.youtube-nocookie.com/embed/${ID}`;

describe("parseYoutubeLink: accepted forms", () => {
  it.each([
    `https://www.youtube.com/watch?v=${ID}`,
    `https://youtube.com/watch?v=${ID}`,
    `https://m.youtube.com/watch?v=${ID}`,
    `https://www.youtube.com/watch?v=${ID}&t=42s&utm_source=x`,
    `https://www.youtube.com/watch?feature=share&v=${ID}`,
    `https://www.youtube.com/watch/?v=${ID}`,
    `https://www.youtube.com/live/${ID}`,
    `https://youtube.com/live/${ID}?feature=share`,
    `https://m.youtube.com/live/${ID}/`,
    `https://youtu.be/${ID}`,
    `https://youtu.be/${ID}?t=10`,
    `https://youtu.be/${ID}/`,
    `HTTPS://YOUTU.BE/${ID}`,
    `  https://youtu.be/${ID}  `,
  ])("accepts %s", (input) => {
    const r = parseYoutubeLink(input);
    expect(r).toMatchObject({ ok: true, videoId: ID, watchUrl: WATCH, embedUrl: EMBED });
  });

  it("embeds on the privacy-enhanced domain and never on the plain one", () => {
    const r = parseYoutubeLink(`https://youtu.be/${ID}`);
    if (!r.ok) throw new Error("expected ok");
    expect(new URL(r.embedUrl).hostname).toBe("www.youtube-nocookie.com");
    expect(r.embedUrl).not.toContain("youtube.com/");
  });

  it("accepts ids with underscores and dashes", () => {
    expect(parseYoutubeLink("https://youtu.be/a_b-c_d-e_f")).toMatchObject({ ok: true });
  });
});

describe("parseYoutubeLink: rejected forms", () => {
  const rejected: [string, string][] = [
    ["http scheme", `http://www.youtube.com/watch?v=${ID}`],
    ["no scheme", `www.youtube.com/watch?v=${ID}`],
    ["scheme without slashes", `https:youtu.be/${ID}`],
    ["javascript scheme", "javascript:alert(1)"],
    ["data scheme", "data:text/html,hi"],
    ["empty", ""],
    ["other host", `https://vimeo.com/${ID}`],
    ["lookalike suffix", `https://youtube.com.evil.example/watch?v=${ID}`],
    ["lookalike prefix", `https://evilyoutube.com/watch?v=${ID}`],
    ["subdomain of a lookalike", `https://www.youtube.com.evil.example/live/${ID}`],
    ["music host", `https://music.youtube.com/watch?v=${ID}`],
    ["nocookie host given as a link", `https://www.youtube-nocookie.com/embed/${ID}`],
    ["credentials", `https://user:pw@www.youtube.com/watch?v=${ID}`],
    ["credentials trick", `https://www.youtube.com@evil.example/watch?v=${ID}`],
    ["port", `https://www.youtube.com:8443/watch?v=${ID}`],
    ["embed path", `https://www.youtube.com/embed/${ID}`],
    ["shorts path", `https://www.youtube.com/shorts/${ID}`],
    ["playlist page", "https://www.youtube.com/playlist?list=PLabcdefghijk"],
    ["watch with only a list", "https://www.youtube.com/watch?list=PLabcdefghijk"],
    ["channel id", "https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv"],
    ["handle", "https://www.youtube.com/@somecouple"],
    ["legacy user", "https://www.youtube.com/user/somecouple"],
    ["custom channel", "https://www.youtube.com/c/somecouple"],
    ["live without id", "https://www.youtube.com/live"],
    ["live with a channel-like path", "https://www.youtube.com/live/abc/def"],
    ["watch without v", "https://www.youtube.com/watch"],
    ["watch with two v", `https://www.youtube.com/watch?v=${ID}&v=${ID}`],
    ["short id", "https://youtu.be/abc"],
    ["long id", `https://youtu.be/${ID}x`],
    ["id with bad characters", "https://youtu.be/abc<script>"],
    ["id with spaces", "https://youtu.be/abc def ghi"],
    ["youtu.be root", "https://youtu.be/"],
    ["youtu.be extra path", `https://youtu.be/${ID}/more`],
    ["site root", "https://www.youtube.com/"],
    ["too long", `https://youtu.be/${ID}?x=${"a".repeat(2100)}`],
  ];
  it.each(rejected)("rejects %s", (_, input) => {
    const r = parseYoutubeLink(input);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message.length).toBeGreaterThan(10);
  });

  it("does not call a bare /live link a channel", () => {
    const r = parseYoutubeLink("https://www.youtube.com/live");
    expect(r.ok ? "" : r.message).not.toMatch(/Channel/);
  });

  it("tells playlists, channels, embeds and shorts apart with their own messages", () => {
    const msg = (u: string) => {
      const r = parseYoutubeLink(u);
      return r.ok ? "" : r.message;
    };
    expect(msg("https://www.youtube.com/playlist?list=PLabcdefghijk")).toMatch(/Playlist/);
    expect(msg("https://www.youtube.com/@somecouple")).toMatch(/Channel/);
    expect(msg(`https://www.youtube.com/embed/${ID}`)).toMatch(/Embed and Shorts/);
    expect(msg(`https://www.youtube.com/shorts/${ID}`)).toMatch(/Embed and Shorts/);
    expect(msg(`http://youtu.be/${ID}`)).toMatch(/https/);
  });
});

describe("embedUrlFor and youtubeLinkField", () => {
  it("builds the embed address from a saved link", () => {
    expect(embedUrlFor(WATCH)).toBe(EMBED);
  });
  it("returns nothing for empty or unaccepted saved values", () => {
    expect(embedUrlFor(undefined)).toBeUndefined();
    expect(embedUrlFor(null)).toBeUndefined();
    expect(embedUrlFor("")).toBeUndefined();
    expect(embedUrlFor("https://evil.example/x")).toBeUndefined();
  });
  it("normalises on parse and reports the message on failure", () => {
    expect(youtubeLinkField.parse(`https://youtu.be/${ID}?t=5`)).toBe(WATCH);
    const bad = youtubeLinkField.safeParse("https://vimeo.com/1");
    expect(bad.success).toBe(false);
    if (!bad.success) expect(bad.error.issues[0]!.message).toMatch(/youtube/i);
    expect(youtubeLinkField.safeParse(42).success).toBe(false);
  });
});
