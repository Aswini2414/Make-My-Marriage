// Browser-side file download from our own API. No server-only imports.

export type DownloadResult = { ok: true; filename: string } | { ok: false; message: string };

const FALLBACK_ERROR = "We couldn't prepare the file. Please try again.";

function filenameFrom(header: string | null, fallback: string): string {
  const match = header && /filename="?([^";]+)"?/i.exec(header);
  return match ? match[1]!.replace(/[\\/]/g, "_") : fallback;
}

/**
 * Fetches a file from our own API and saves it through the browser. On failure returns the
 * API's own message when it sent one (such as "narrow the filters"), else a plain sentence.
 */
export async function downloadFile(path: string, fallbackName: string): Promise<DownloadResult> {
  try {
    const res = await fetch(path);
    if (!res.ok) {
      const body = await res.json().catch(() => undefined);
      const message = typeof body?.error?.message === "string" ? body.error.message : undefined;
      return { ok: false, message: message ?? FALLBACK_ERROR };
    }
    const filename = filenameFrom(res.headers.get("content-disposition"), fallbackName);
    const url = URL.createObjectURL(await res.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    // Revoked after the click has been handled.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { ok: true, filename };
  } catch {
    return {
      ok: false,
      message: "We couldn't reach the server. Check your connection and try again.",
    };
  }
}
