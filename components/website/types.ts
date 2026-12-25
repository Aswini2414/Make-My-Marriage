import type { Theme } from "@/modules/weddings/schema";
import type { LanguageCode } from "@/modules/website/languages";
import type { Symbol_ } from "@/modules/website/symbols";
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
  /** Optional wording on the public site (empty text and null mean none). */
  blessingLine: string;
  hostsLine: string;
  secondaryLanguage: LanguageCode | null;
  secondaryNames: string;
  /** null: the theme's own symbol. */
  symbol: Symbol_ | null;
  showCountdown: boolean;
  liveLinks: LiveLink[];
};

/** The couple, as the server page knows them. */
export type Couple = { brideName: string; groomName: string; weddingDate: string };
