import { vi } from "vitest";
import type { Website } from "@/components/website/types";

export type Call = { method: string; url: string; body?: unknown };
export const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
export const failure = (code: string, message: string, status = 400, fields?: object) =>
  json({ error: { code, message, ...(fields ? { fields } : {}) } }, status);

export const EVENTS = [
  { eventId: "a".repeat(24), name: "Haldi", date: "2027-02-12", time: "10:00" },
  { eventId: "b".repeat(24), name: "Muhurtham", date: "2027-02-14", time: "07:30" },
  { eventId: "c".repeat(24), name: "Reception", date: "2027-02-14", time: "19:00" },
];

export const COUPLE = { brideName: "Radha", groomName: "Krishna", weddingDate: "2027-02-14" };

export const site = (over: Partial<Website> = {}): Website => ({
  slug: "radha-krishna",
  path: "/w/radha-krishna",
  url: "http://localhost:3000/w/radha-krishna",
  theme: "kalyanam",
  themes: [
    "kalyanam",
    "jasmine",
    "studio",
    "blush",
    "gopuram",
    "mayuri",
    "pushpa",
    "grace",
    "linen",
  ],
  published: true,
  galleryEnabled: false,
  coverFileId: null,
  coverFocusX: 50,
  coverFocusY: 35,
  coverZoom: 1,
  coverFit: "fill",
  blessingLine: "",
  hostsLine: "",
  secondaryLanguage: null,
  secondaryNames: "",
  symbol: null,
  showCountdown: true,
  liveLinks: EVENTS.map((e) => ({ ...e, youtubeLink: null, embedUrl: null })),
  ...over,
});

/** Replaces fetch with a table of answers keyed "METHOD /path"; anything else fails the test. */
export function fakeApi(answers: Record<string, () => Response | Promise<Response>>) {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET";
    calls.push({
      method,
      url,
      body: typeof init.body === "string" ? JSON.parse(init.body) : init.body,
    });
    const answer = answers[`${method} ${url}`];
    if (!answer) throw new Error(`unexpected ${method} ${url}`);
    return answer();
  });
  return {
    calls,
    called: (method: string, url: string) =>
      calls.filter((c) => c.method === method && c.url === url),
  };
}
