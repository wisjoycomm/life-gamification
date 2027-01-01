/**
 * The one way from the web code to the phone it runs on. The phone app (mobile/) is built with LIFEOS_APP=1; in every
 * other build `isApp` is false and nothing of ./native is in the files.
 */
export const isApp = process.env.NEXT_PUBLIC_LIFEOS_APP === "1";

// Written out again: the bundler drops the import only when it can see the value right here.
const native = process.env.NEXT_PUBLIC_LIFEOS_APP === "1" ? () => import("./native") : undefined;

/** Gives the player a file: a download in a browser. An app has no downloads, so there the phone asks where it should go. */
export async function saveFile(name: string, blob: Blob): Promise<void> {
  if (native) return (await native()).shareFile(name, blob);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** For showing a picture to friends: the share sheet where the browser has one for files, else a download. */
export async function shareFile(name: string, blob: Blob): Promise<void> {
  const files = [new File([blob], name, { type: blob.type })];
  if (native || !navigator.canShare?.({ files })) return saveFile(name, blob);
  try {
    await navigator.share({ files });
  } catch (error) {
    if ((error as Error).name !== "AbortError") await saveFile(name, blob); // Closing the sheet is an answer too.
  }
}

/** Opens the share sheet. Where there is none the link goes to the clipboard, and then the answer is true. */
export async function shareLink(url: string): Promise<boolean> {
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ url });
      return false;
    } catch (error) {
      if ((error as Error).name === "AbortError") return false;
    }
  }
  await navigator.clipboard.writeText(url);
  return true;
}

/** Before anything of the app shows: puts back data that the phone has thrown away, then keeps a copy from now on. */
export async function startApp(): Promise<void> {
  await (await native?.())?.start();
}
