"use client";

import { useEffect, useRef, useState } from "react";
import { PlayArrowIcon, PlayCircleIcon } from "@/components/icons";

// The one piece of the website that needs JavaScript. Nothing is asked of YouTube until the
// visitor presses play: the button is drawn by us, not a thumbnail from their servers.

/** Only the no-cookie embed the API builds is ever put in an iframe. */
const EMBED_URL = /^https:\/\/www\.youtube-nocookie\.com\/embed\/[A-Za-z0-9_-]{11}$/;

export function LiveStream({
  embedUrl,
  title,
  modern = false,
}: {
  embedUrl: string;
  title: string;
  modern?: boolean;
}) {
  const [playing, setPlaying] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  // The button that had focus is gone; hand focus to the player.
  useEffect(() => {
    if (playing) frame.current?.focus();
  }, [playing]);

  if (!EMBED_URL.test(embedUrl)) return null;
  const box = modern
    ? "aspect-video w-full border border-(--site-accent-text)/30"
    : "aspect-video w-full rounded-lg border border-(--site-accent)/40";

  return playing ? (
    <iframe
      ref={frame}
      src={`${embedUrl}?autoplay=1`}
      title={title}
      loading="lazy"
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin"
      className={box}
    />
  ) : (
    <button
      type="button"
      onClick={() => setPlaying(true)}
      aria-label={`Play the live stream: ${title}`}
      className={`${box} flex cursor-pointer flex-col items-center justify-center gap-3 ${
        modern ? "bg-(--site-accent-text)/10" : "bg-(--site-secondary)/10"
      }`}
    >
      {modern ? (
        <PlayCircleIcon className="text-5xl text-(--site-accent-text)" />
      ) : (
        <span className="flex size-12 items-center justify-center rounded-full bg-(--site-secondary) text-(--site-page)">
          <PlayArrowIcon className="text-2xl" />
        </span>
      )}
      <span className="hidden text-sm font-medium sm:block">YouTube Live Stream</span>
    </button>
  );
}
