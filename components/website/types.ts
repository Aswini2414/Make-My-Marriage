import type { Theme } from "@/modules/weddings/schema";
import type { CoverFit } from "@/modules/website/cover";

/** What GET /api/wedding/website returns (docs/api-design.md, "Wedding website"). */
export type LiveLink = {
  eventId: string;
  name: string;
  date: string;
  time: string;
  youtubeLink: string | null;
  embedUrl: string | null;
};

export type Website = {
  slug: string;
  path: string;
  url: string;
  theme: Theme;
  themes: Theme[];
  published: boolean;
  galleryEnabled: boolean;
  coverFileId: string | null;
  /** How the cover photo is framed (modules/website/cover.ts). */
  coverFocusX: number;
  coverFocusY: number;
  coverZoom: number;
  /** Fill the frame, or show the whole photo. */
  coverFit: CoverFit;
  liveLinks: LiveLink[];
};

/** The couple, as the server page knows them. */
export type Couple = { brideName: string; groomName: string; weddingDate: string };
