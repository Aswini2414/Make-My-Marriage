"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/Button";
import { FormBanner } from "@/components/form/FormBanner";
import { ToastProvider } from "@/components/ui/Toast";
import { getJson } from "@/lib/api-client";
import type { Theme } from "@/modules/weddings/schema";
import { AddressCard } from "./AddressCard";
import { CoverCard } from "./CoverCard";
import { GalleryCard } from "./GalleryCard";
import { GuestsSeeCard } from "./GuestsSeeCard";
import { LiveLinksCard } from "./LiveLinksCard";
import { LookCard } from "./LookCard";
import { framingFromFields } from "@/modules/website/cover";
import { PreviewCard } from "./PreviewCard";
import { StatusCard } from "./StatusCard";
import { WordingCard } from "./WordingCard";
import type { Couple, LiveLink, Website } from "./types";
import { useUnsavedGuard } from "./useUnsavedGuard";

type Props = { couple: Couple; isAdmin: boolean };

/** The Website settings page. Admins and Managers open it; the server enforces who may change what. */
export function WebsiteView(props: Props) {
  return (
    <ToastProvider>
      <Page {...props} />
    </ToastProvider>
  );
}

function Skeleton() {
  return (
    <div
      role="status"
      aria-label="Loading your website settings"
      className="animate-pulse space-y-6"
    >
      {[28, 40, 48, 64].map((h) => (
        <div key={h} className="rounded-card bg-lilac/60" style={{ height: `${h * 4}px` }} />
      ))}
    </div>
  );
}

function Page({ couple, isAdmin }: Props) {
  const [website, setWebsite] = useState<Website>();
  const [loadError, setLoadError] = useState<string>();
  const [theme, setTheme] = useState<Theme>();
  const [cover, setCover] = useState<{ fileId: string; url: string }>();
  const [dirty, setDirty] = useState<Record<string, boolean>>({});

  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    void getJson<{ website: Website }>("/api/wedding/website").then((res) => {
      if (!live) return;
      if (!res.ok) return setLoadError(res.error.message);
      setWebsite(res.data.website);
      setTheme(res.data.website.theme);
    });
    return () => {
      live = false;
    };
  }, [attempt]);
  const retry = () => {
    setLoadError(undefined);
    setAttempt((n) => n + 1);
  };

  // The photo comes through a short-lived signed link, fetched here and kept only in state.
  const coverFileId = website?.coverFileId;
  useEffect(() => {
    if (!coverFileId) return;
    let live = true;
    void getJson<{ url: string }>(`/api/files/${coverFileId}/download-url`).then((res) => {
      if (live && res.ok) setCover({ fileId: coverFileId, url: res.data.url });
    });
    return () => {
      live = false;
    };
  }, [coverFileId]);
  // Only a link made for the photo that is saved now counts.
  const coverUrl = cover && cover.fileId === coverFileId ? cover.url : undefined;

  const markAddress = useCallback(
    (value: boolean) =>
      setDirty((all) => (all.address === value ? all : { ...all, address: value })),
    [],
  );
  const markLinks = useCallback(
    (value: boolean) => setDirty((all) => (all.links === value ? all : { ...all, links: value })),
    [],
  );

  const markWording = useCallback(
    (value: boolean) =>
      setDirty((all) => (all.wording === value ? all : { ...all, wording: value })),
    [],
  );

  const themeChanged = !!website && !!theme && theme !== website.theme;
  const { dialog } = useUnsavedGuard(
    themeChanged || dirty.address === true || dirty.links === true || dirty.wording === true,
  );

  // Another card saving must not throw away a theme chosen here but not saved yet.
  const replace = useCallback((next: Website) => setWebsite(next), []);
  const replaceWithTheme = useCallback((next: Website) => {
    setWebsite(next);
    setTheme(next.theme);
  }, []);
  const mergeLinks = useCallback((updates: LiveLink[]) => {
    setWebsite((current) =>
      current
        ? {
            ...current,
            liveLinks: current.liveLinks.map(
              (link) => updates.find((u) => u.eventId === link.eventId) ?? link,
            ),
          }
        : current,
    );
  }, []);

  return (
    <>
      <header className="border-b border-border/60 bg-ivory px-5 py-5 sm:px-8">
        <h1 className="text-3xl leading-tight text-plum sm:text-[40px]">
          Your wedding <em className="text-champagne-deep">website</em>
        </h1>
        <p className="mt-2 text-sm text-ink-secondary">
          Share one link with every guest. Nothing private is ever shown.
        </p>
      </header>

      <div className="flex-1 p-5 sm:p-8">
        {loadError ? (
          <div className="max-w-xl">
            <FormBanner>{loadError}</FormBanner>
            <Button variant="secondary" className="mt-4 h-11 px-6" onClick={retry}>
              Try again
            </Button>
          </div>
        ) : !website || !theme ? (
          <Skeleton />
        ) : (
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-w-0 space-y-6">
              <StatusCard website={website} isAdmin={isAdmin} onChange={replace} />
              <AddressCard
                website={website}
                isAdmin={isAdmin}
                onChange={replace}
                onDirty={markAddress}
              />
              <LookCard
                website={website}
                couple={couple}
                value={theme}
                onPick={setTheme}
                onSaved={replaceWithTheme}
              />
              <WordingCard
                website={website}
                theme={theme}
                onSaved={replace}
                onDirty={markWording}
              />
              <CoverCard website={website} couple={couple} coverUrl={coverUrl} onSaved={replace} />
              <GuestsSeeCard couple={couple} />
              <LiveLinksCard links={website.liveLinks} onSaved={mergeLinks} onDirty={markLinks} />
              <GalleryCard enabled={website.galleryEnabled} />
            </div>
            <div className="lg:sticky lg:top-6">
              <PreviewCard
                couple={couple}
                theme={theme}
                coverUrl={coverUrl}
                framing={framingFromFields(website)}
                fit={website.coverFit}
                events={website.liveLinks}
              />
            </div>
          </div>
        )}
      </div>
      {dialog}
    </>
  );
}
