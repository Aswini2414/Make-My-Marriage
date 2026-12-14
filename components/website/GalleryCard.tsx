import { Card } from "./Card";
import { GALLERY_SHARING_AVAILABLE } from "./constants";

/** The gallery switch. Disabled until guests can share photos (Phase 8). */
export function GalleryCard({ enabled }: { enabled: boolean }) {
  const locked = !GALLERY_SHARING_AVAILABLE;
  return (
    <Card id="gallery" title="Photo gallery">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p id="gallery-label" className="text-sm text-ink">
            Show the photo gallery on the site
          </p>
          <p id="gallery-help" className="mt-0.5 text-xs text-ink-secondary">
            {locked ? "Available once guests can share photos." : "Guests see it on your site."}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-labelledby="gallery-label"
          aria-describedby="gallery-help"
          disabled={locked}
          className={`flex h-7 w-12 shrink-0 items-center rounded-full border border-border p-1 transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
            enabled ? "justify-end bg-plum" : "justify-start bg-lilac"
          }`}
        >
          <span className={`size-5 rounded-full ${enabled ? "bg-ivory" : "bg-mauve"}`} />
        </button>
      </div>
    </Card>
  );
}
