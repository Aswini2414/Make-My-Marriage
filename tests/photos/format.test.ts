import { describe, expect, it } from "vitest";
import {
  formatBytes,
  listQuery,
  photoCountText,
  photoTime,
  storageNotice,
  uploaderLabel,
} from "@/modules/photos/format";

const GB = 1024 ** 3;
const store = (usedBytes: number, capBytes = 5 * GB) => ({ usedBytes, capBytes, photoCount: 0 });

describe("photo helpers", () => {
  it("formats sizes in MB under a gigabyte and GB above", () => {
    expect(formatBytes(850 * 1024 ** 2)).toBe("850 MB");
    expect(formatBytes(5 * GB)).toBe("5 GB");
    expect(formatBytes(4.6 * GB)).toBe("4.6 GB");
  });

  it("warns at 80% and at 100% but not at 79%", () => {
    expect(storageNotice(store(Math.floor(5 * GB * 0.79)))).toBeNull();
    expect(storageNotice(store(4 * GB))?.text).toBe("Storage nearly full: 4 GB of 5 GB used.");
    expect(storageNotice(store(5 * GB))?.text).toBe("Storage is full. New uploads are paused.");
    expect(storageNotice(store(0, 0))).toBeNull();
  });

  it("builds the list query", () => {
    expect(listQuery({ filter: "all", showHidden: true })).toBe("/api/photos?limit=24");
    expect(listQuery({ filter: "none", showHidden: false, cursor: "abc" })).toBe(
      "/api/photos?limit=24&eventId=none&hidden=false&cursor=abc",
    );
  });

  it("words counts, names and times", () => {
    expect(photoCountText(1)).toBe("1 photo");
    expect(photoCountText(0)).toBe("0 photos");
    expect(uploaderLabel(null)).toBe("Guest");
    expect(uploaderLabel("")).toBe("Guest");
    expect(photoTime("2027-02-13T10:48:00.000Z")).toBe("13 Feb, 4:18 PM");
  });
});
