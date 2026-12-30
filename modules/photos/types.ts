// The shapes the Photos page reads from the API. No server imports: the browser uses this file.

export type QrCodeItem = {
  id: string;
  label: string;
  /** null is the whole-wedding code. */
  eventId: string | null;
  uploadsOpen: boolean;
  uploadUrl: string;
  photoCount: number;
};

export type Storage = { usedBytes: number; capBytes: number; photoCount: number };

export type QrCodeList = { items: QrCodeItem[]; storage: Storage };

export type PhotoItem = {
  id: string;
  eventId: string | null;
  eventName: string | null;
  uploaderName: string | null;
  hidden: boolean;
  width: number;
  height: number;
  createdAt: string;
  thumbUrl: string | null;
  fullUrl: string | null;
};

export type PhotoPage = { items: PhotoItem[]; nextCursor: string | null };

/** "all" and "none" (photos with no event) are filters; anything else is an event id. */
export type PhotoFilter = "all" | "none" | (string & {});
