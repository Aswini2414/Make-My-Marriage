// Copying a text that first has to be fetched. Browser-safe, with the clipboard passed in so tests
// run it without a browser.
//
// Safari and every browser on iPhone only allow a clipboard write while the tap is still being
// handled: after `await fetch(...)` they refuse it. So the write is started at once, in the tap,
// with a promise for the text, which the browser waits for.

export type CopyResult = "copied" | "unavailable" | "refused";

type ClipboardLike = {
  writeText?: (text: string) => Promise<void>;
  write?: (items: ClipboardItem[]) => Promise<void>;
};

/**
 * Copies the text `load` resolves to. "unavailable" means the text could not be fetched;
 * "refused" means the browser would not write it. Call it directly from the click handler.
 */
export async function copyWhenReady(
  load: () => Promise<string | undefined>,
  clipboard: ClipboardLike | undefined,
  Item: typeof ClipboardItem | undefined,
): Promise<CopyResult> {
  const text = load().catch(() => undefined);

  if (clipboard?.write && Item) {
    // Nothing may be awaited before this call.
    const blob = text.then((value) => {
      if (value === undefined) throw new Error("nothing to copy");
      return new Blob([value], { type: "text/plain" });
    });
    // The browser reads the promise; this keeps an early rejection from being reported as unhandled.
    blob.catch(() => {});
    try {
      await clipboard.write([new Item({ "text/plain": blob })]);
      return "copied";
    } catch {
      // An older browser without promise support in ClipboardItem: try the plain way below.
    }
  }

  const value = await text;
  if (value === undefined) return "unavailable";
  try {
    if (!clipboard?.writeText) return "refused";
    await clipboard.writeText(value);
    return "copied";
  } catch {
    return "refused";
  }
}
