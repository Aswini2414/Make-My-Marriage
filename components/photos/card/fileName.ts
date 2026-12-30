// File names for the printable QR card: "<names>-<event>-photo-qr.png". No server imports.

/** Lower-case letters and digits joined by dashes. Other scripts drop out (NFKD keeps Latin bases). */
export function slugPart(text: string | null | undefined, max = 40): string {
  return (text ?? "")
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/g, "")
    .toLowerCase();
}

export function cardFileName(
  spec: { bride: string; groom: string; event: string | null },
  ext: "png" | "pdf",
): string {
  const names = [slugPart(spec.bride), slugPart(spec.groom)].filter(Boolean).join("-") || "wedding";
  const parts = [names, slugPart(spec.event), "photo-qr"].filter(Boolean);
  return `${parts.join("-")}.${ext}`;
}
