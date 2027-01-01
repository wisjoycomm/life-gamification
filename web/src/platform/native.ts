import { App } from "@capacitor/app";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { startSafeCopy, type CopyFiles } from "../store/safe-copy";
import { resolveView, settingsPage, tabOf, viewHref } from "../ui/shell/navigation";
import { backStep, backTo } from "./back";

const base64 = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(",", 2)[1]);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

export async function shareFile(name: string, blob: Blob): Promise<void> {
  const { uri } = await Filesystem.writeFile({ path: name, data: await base64(blob), directory: Directory.Cache });
  // Closing the phone's list of places counts as an error there. The player has only changed their mind.
  await Share.share({ files: [uri] }).catch((error: unknown) => { if (!/cancel/i.test(String(error))) throw error; });
}

/** Files that only this app can read. The phone does not clear them, as it may do with the storage of a web view. */
const copyFiles: CopyFiles = {
  read: async (path) => {
    const there = await Filesystem.stat({ path, directory: Directory.Data }).then(() => true, () => false);
    return there ? String((await Filesystem.readFile({ path, directory: Directory.Data, encoding: Encoding.UTF8 })).data) : null;
  },
  write: async (name, text) => { await Filesystem.writeFile({ path: name, data: text, directory: Directory.Data, encoding: Encoding.UTF8 }); },
};

function listenForBack() {
  void App.addListener("backButton", () => {
    const dialog = document.querySelector<HTMLDialogElement>("dialog[open]"), hash = location.hash.slice(1);
    const step = backStep({ dialog: dialog !== null, panel: document.querySelector(".focus-dock[role=dialog]") !== null, hash });
    if (step === "dialog") dialog?.close();
    else if (step === "panel") window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    else if (step === "home") location.hash = viewHref(backTo(resolveView(hash), tabOf, settingsPage(hash) !== undefined)).slice(2);
    // Out of sight, not ended: a session keeps running.
    else void App.minimizeApp();
  });
}

export async function start() {
  listenForBack();
  await startSafeCopy(copyFiles);
}
