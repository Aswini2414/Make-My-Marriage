"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { deleteJson, getJson, patchJson, postJson } from "@/lib/api-client";
import { ToastProvider, useToast } from "@/components/ui/Toast";
import { allHidden, BULK_LIMIT, filterChips, photoCountText } from "@/modules/photos/format";
import type { PhotoFilter, PhotoItem, QrCodeItem, QrCodeList } from "@/modules/photos/types";
import { DeletePhotosModal } from "./DeletePhotosModal";
import { PhotoDrawer } from "./PhotoDrawer";
import { PhotoGrid } from "./PhotoGrid";
import { GridSkeleton, LoadError, NoPhotosHere, PhotosEmpty, QrSkeleton } from "./PhotoStates";
import { PhotoToolbar } from "./PhotoToolbar";
import { QrCodesCard } from "./QrCodesCard";
import type { Couple } from "./QrRow";
import { SelectionBar } from "./SelectionBar";
import { StorageNotice } from "./StorageNotice";
import { usePhotoList } from "./usePhotoList";

type Qr =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: QrCodeList };

type Deleting = { ids: string[]; from: "drawer" | "bar" };

/** The Photos page: QR codes, the storage notice, the photo grid, and everything done to photos. */
export function PhotosView({ couple }: { couple: Couple }) {
  return (
    <ToastProvider>
      <Photos couple={couple} />
    </ToastProvider>
  );
}

function Photos({ couple }: { couple: Couple }) {
  const toast = useToast();
  const [qr, setQr] = useState<Qr>({ status: "loading" });
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [filter, setFilter] = useState<PhotoFilter>("all");
  const [showHidden, setShowHidden] = useState(true);
  const list = usePhotoList(filter, showHidden);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [note, setNote] = useState<string>();
  const [openId, setOpenId] = useState<string>();
  const [drawerError, setDrawerError] = useState<string>();
  const [deleting, setDeleting] = useState<Deleting>();
  const [deleteError, setDeleteError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const lastOpened = useRef<string | undefined>(undefined);

  // ---- QR codes and storage ----

  const loadQr = useCallback(async (quiet = false) => {
    const res = await getJson<QrCodeList>("/api/qr-codes");
    if (res.ok) setQr({ status: "ready", data: res.data });
    else if (!quiet) setQr({ status: "error", message: res.error.message });
  }, []);
  useEffect(() => {
    let live = true;
    getJson<QrCodeList>("/api/qr-codes").then((res) => {
      if (live)
        setQr(
          res.ok
            ? { status: "ready", data: res.data }
            : { status: "error", message: res.error.message },
        );
    });
    return () => {
      live = false;
    };
  }, []);

  async function toggleUploads(item: QrCodeItem, next: boolean) {
    const set = (open: boolean) =>
      setQr((q) =>
        q.status === "ready"
          ? {
              status: "ready",
              data: {
                ...q.data,
                items: q.data.items.map((i) =>
                  i.id === item.id ? { ...i, uploadsOpen: open } : i,
                ),
              },
            }
          : q,
      );
    setPending((p) => new Set(p).add(item.id));
    set(next);
    const res = await patchJson(`/api/qr-codes/${item.id}`, { uploadsOpen: next });
    setPending((p) => {
      const rest = new Set(p);
      rest.delete(item.id);
      return rest;
    });
    if (!res.ok) {
      set(!next);
      toast("We couldn't change that. Please try again.", "error");
    }
  }

  // ---- The list ----

  const { items } = list;
  const refreshIfStale = list.refreshIfStale;
  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && refreshIfStale();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refreshIfStale]);

  const resetView = () => {
    setSelected(new Set());
    setNote(undefined);
    setOpenId(undefined);
  };
  const changeFilter = (next: PhotoFilter) => {
    if (next === filter) return;
    resetView();
    setFilter(next);
  };
  const changeShowHidden = (next: boolean) => {
    resetView();
    setShowHidden(next);
  };

  // Focus goes back to the photo that was open, or to Select if that photo is gone.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !openId && !deleting && document.activeElement === document.body) {
      (
        document.querySelector<HTMLElement>(`[data-focus-return="photo-${lastOpened.current}"]`) ??
        document.querySelector<HTMLElement>('[data-focus-return="select"]')
      )?.focus();
    }
    wasOpen.current = !!openId;
  }, [openId, deleting]);

  const open = (id: string | undefined) => {
    if (id) lastOpened.current = id;
    setDrawerError(undefined);
    setOpenId(id);
  };

  // ---- Selection ----

  const toggleSelect = (id: string) => {
    setNote(undefined);
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else if (next.size >= BULK_LIMIT) {
        setNote(`You can select up to ${BULK_LIMIT} photos at a time.`);
      } else next.add(id);
      return next;
    });
  };
  const leaveSelecting = () => {
    setSelecting(false);
    setSelected(new Set());
    setNote(undefined);
  };

  const selectedPhotos = items.filter((p) => selected.has(p.id));

  /** After photos are removed from the list, the drawer moves to the next one, or closes. */
  function afterRemoval(gone: ReadonlySet<string>) {
    if (openId && gone.has(openId)) {
      const at = items.findIndex((p) => p.id === openId);
      const rest = items.filter((p) => !gone.has(p.id));
      const near = items.slice(at + 1).find((p) => !gone.has(p.id)) ?? rest[Math.max(0, at - 1)];
      setOpenId(near?.id);
      if (near) lastOpened.current = near.id;
    }
    list.remove(gone);
    setSelected((s) => new Set([...s].filter((id) => !gone.has(id))));
  }

  async function bulk(action: "hide" | "show" | "delete", ids: string[]): Promise<boolean> {
    const verb = action === "delete" ? "delete" : action;
    setBusy(true);
    const res = await postJson<{ updated: number }>("/api/photos/bulk", { action, ids });
    setBusy(false);
    if (!res.ok) {
      if (res.error.code === "NOT_FOUND") {
        // One of them was removed somewhere else: show what is really there.
        list.reload();
        setSelected(new Set());
        setNote("Some of those photos were already gone. The list has been refreshed.");
      } else {
        setNote(
          `We couldn't ${verb} ${photoCountText(ids.length)}. Nothing was changed. Please try again.`,
        );
      }
      return false;
    }
    const failed = ids.length - res.data.updated;
    if (failed > 0) {
      list.reload();
      setNote(`${failed} of ${ids.length} photos couldn't be changed. They are still selected.`);
      return false;
    }
    if (action === "delete" || (action === "hide" && !showHidden)) afterRemoval(new Set(ids));
    else list.update(new Set(ids), { hidden: action === "hide" });
    setSelected(new Set());
    setNote(undefined);
    if (action === "delete") void loadQr(true);
    toast(
      action === "delete"
        ? `${photoCountText(ids.length)} deleted`
        : `${photoCountText(ids.length)} ${action === "hide" ? "hidden" : "shown"}`,
    );
    return true;
  }

  // ---- One photo, in the drawer ----

  async function toggleHidden(photo: PhotoItem) {
    setBusy(true);
    setDrawerError(undefined);
    const res = await patchJson(`/api/photos/${photo.id}`, { hidden: !photo.hidden });
    setBusy(false);
    if (!res.ok) return setDrawerError(res.error.message);
    if (!photo.hidden && !showHidden) afterRemoval(new Set([photo.id]));
    else list.update(new Set([photo.id]), { hidden: !photo.hidden });
    toast(photo.hidden ? "Photo shown" : "Photo hidden");
  }

  async function download(photo: PhotoItem) {
    setBusy(true);
    setDrawerError(undefined);
    const res = await getJson<{ url: string; fileName: string }>(
      `/api/photos/${photo.id}/download`,
    );
    setBusy(false);
    if (!res.ok) return setDrawerError("We couldn't prepare the download. Please try again.");
    // The link makes the browser save the file; the page stays where it is.
    const link = document.createElement("a");
    link.href = res.data.url;
    link.download = res.data.fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    toast("Download started");
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteError(undefined);
    const { ids } = deleting;
    if (ids.length === 1 && deleting.from === "drawer") {
      setBusy(true);
      const res = await deleteJson(`/api/photos/${ids[0]}`);
      setBusy(false);
      if (!res.ok) return setDeleteError(res.error.message);
      setDeleting(undefined);
      afterRemoval(new Set(ids));
      void loadQr(true);
      toast("Photo deleted");
      return;
    }
    const ok = await bulk("delete", ids);
    if (ok) setDeleting(undefined);
    else {
      setDeleting(undefined);
    }
  }

  // ---- What to show ----

  const chips =
    qr.status === "ready"
      ? filterChips(qr.data.items, qr.data.storage)
      : [{ key: "all", label: "All" }];
  const photosEmpty =
    list.status === "ready" && items.length === 0 && filter === "all" && showHidden;
  const openIndex = openId ? items.findIndex((p) => p.id === openId) : -1;

  return (
    <main className="flex flex-1 flex-col gap-6 px-4 py-6 pb-28 sm:p-8 sm:pb-28">
      <div className="min-w-0">
        <h1 className="text-3xl leading-tight text-plum sm:text-4xl">
          <em className="text-champagne-deep">Photos</em>
        </h1>
        <p className="mt-1 text-sm text-ink-body">
          Guests scan a QR code and upload photos. No login needed.
        </p>
      </div>

      <div className="flex max-w-6xl flex-col gap-6">
        {qr.status === "ready" && <StorageNotice storage={qr.data.storage} />}

        <section
          aria-labelledby="qr-heading"
          className="rounded-card border border-border bg-surface p-4 shadow-card sm:p-6"
        >
          <div className="mb-2 flex items-center justify-between gap-4">
            <h2 id="qr-heading" className="font-display text-2xl text-ink">
              QR codes
            </h2>
            {qr.status === "ready" && (
              <span className="text-[13px] text-ink-secondary">
                {qr.data.items.length} {qr.data.items.length === 1 ? "QR code" : "QR codes"}
              </span>
            )}
          </div>
          {qr.status === "loading" && <QrSkeleton />}
          {qr.status === "error" && (
            <LoadError
              what="your QR codes"
              message={qr.message}
              onRetry={() => {
                setQr({ status: "loading" });
                void loadQr();
              }}
            />
          )}
          {qr.status === "ready" && (
            <QrCodesCard
              items={qr.data.items}
              couple={couple}
              pending={pending}
              onToggle={toggleUploads}
            />
          )}
        </section>

        {list.status === "loading" && (
          <>
            <GridSkeleton />
          </>
        )}
        {list.status === "error" && (
          <LoadError what="your photos" message={list.error} onRetry={list.reload} />
        )}
        {photosEmpty && <PhotosEmpty />}
        {list.status === "ready" && !photosEmpty && (
          <>
            <PhotoToolbar
              chips={chips}
              filter={filter}
              onFilter={changeFilter}
              selecting={selecting}
              onToggleSelect={() => (selecting ? leaveSelecting() : setSelecting(true))}
              showHidden={showHidden}
              onShowHidden={changeShowHidden}
            />
            {items.length === 0 ? (
              <NoPhotosHere
                onShowAll={() => {
                  resetView();
                  setFilter("all");
                  setShowHidden(true);
                }}
              />
            ) : (
              <PhotoGrid
                photos={items}
                selecting={selecting}
                selected={selected}
                onOpen={open}
                onToggle={toggleSelect}
                onImageError={() => void list.refreshLinks()}
              />
            )}
            {list.hasMore && (
              <div className="flex flex-col items-center gap-2">
                <Button
                  variant="secondary"
                  disabled={list.moreBusy}
                  onClick={() => void list.loadMore()}
                >
                  {list.moreBusy ? "Loading…" : "Load more"}
                </Button>
                {list.moreError && (
                  <p role="alert" className="text-[13px] text-error">
                    {list.moreError}
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {selecting && (selected.size > 0 || note) && (
        <SelectionBar
          count={selected.size}
          action={allHidden(selectedPhotos) ? "Show" : "Hide"}
          busy={busy}
          note={note}
          onAction={() => void bulk(allHidden(selectedPhotos) ? "show" : "hide", [...selected])}
          onDelete={() => {
            setDeleteError(undefined);
            setDeleting({ ids: [...selected], from: "bar" });
          }}
          onClear={() => {
            setSelected(new Set());
            setNote(undefined);
          }}
        />
      )}

      {openIndex >= 0 && (
        <PhotoDrawer
          photos={items}
          index={openIndex}
          busy={busy}
          error={drawerError}
          paused={!!deleting}
          onClose={() => open(undefined)}
          onMove={(to) => open(items[to]?.id)}
          onToggleHidden={(p) => void toggleHidden(p)}
          onDelete={(p) => {
            setDeleteError(undefined);
            setDeleting({ ids: [p.id], from: "drawer" });
          }}
          onDownload={(p) => void download(p)}
          onImageError={() => void list.refreshLinks()}
        />
      )}

      {deleting && (
        <DeletePhotosModal
          count={deleting.ids.length}
          busy={busy}
          error={deleteError}
          onKeep={() => setDeleting(undefined)}
          onConfirm={() => void confirmDelete()}
        />
      )}
    </main>
  );
}
