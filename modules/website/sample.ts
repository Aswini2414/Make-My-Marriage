import { todayIST } from "@/lib/dates";
import type { PublicWebsite } from "./public";

// A made-up wedding for the development gallery (/dev/themes): no database, no real people. The
// photos are generated pictures, so nothing is fetched.

export const GALLERY_COVERS = ["none", "fill", "fit-portrait", "fit-landscape"] as const;
export type GalleryCover = (typeof GALLERY_COVERS)[number];

const photo = (width: number, height: number) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d9b99b"/><stop offset="1" stop-color="#7a8f7a"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="${width * 0.5}" cy="${height * 0.4}" r="${Math.min(width, height) * 0.12}" fill="#f4e6d4"/><rect x="${width * 0.38}" y="${height * 0.55}" width="${width * 0.24}" height="${height * 0.4}" rx="${width * 0.04}" fill="#f4e6d4"/></svg>`,
  )}`;

const addDays = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

export function sampleSite(
  theme: string,
  options: { cover: GalleryCover; symbol: boolean; countdown: boolean },
): PublicWebsite {
  const first = addDays(todayIST(), 86);
  const cover =
    options.cover === "fill"
      ? photo(1600, 1000)
      : options.cover === "fit-portrait"
        ? photo(800, 1200)
        : options.cover === "fit-landscape"
          ? photo(1800, 1000)
          : null;
  const event = (name: string, offset: number, time: string, extra = {}) => ({
    name,
    type: name,
    date: addDays(first, offset),
    time,
    venueName: "Sri Venkateswara Kalyana Mandapam",
    address: "Road No. 12, Jubilee Hills",
    dressCode: "Traditional",
    isLiveNow: false,
    ...extra,
  });
  return {
    wedding: {
      brideName: "Radha",
      groomName: "Krishna",
      weddingDate: addDays(first, 1),
      theme,
      galleryEnabled: false,
      coverUrl: cover,
      coverFocusX: 50,
      coverFocusY: 50,
      coverZoom: 1,
      coverFit: options.cover.startsWith("fit") ? "fit" : "fill",
      blessingLine: "With the blessings of our elders",
      hostsLine: "Together with their families",
      secondaryLanguage: "te",
      secondaryNames: "రాధ & కృష్ణ",
      symbol: options.symbol ? null : "none",
      showCountdown: options.countdown,
    },
    events: [
      event("Haldi", 0, "10:00"),
      event("Muhurtham", 1, "07:30", {
        youtubeEmbedUrl: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
      }),
      event("Reception", 1, "19:00"),
    ],
  } as PublicWebsite;
}
