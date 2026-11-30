// The page's half of public/folders-sw.js: the worker serves the files of an opened folder, such as
// a photo, and asks the page for that folder when it needs it. The page has it open already, with
// permission to read and write it; the worker can't ask for that itself.

// The folders opened in this page, by name: what their files' URLs hold, /folders/{name}/...
const folders = new Map<string, FileSystemDirectoryHandle>();

/** Lets the worker serve the files of this folder, for as long as this page is open. */
export function shareFolder(folder: FileSystemDirectoryHandle) {
  folders.set(folder.name, folder);
}

/** Starts the worker, and answers its questions for a folder ({ type: "folder", name }). */
export function registerFoldersWorker() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.addEventListener("message", (event: MessageEvent) => {
    if (event.data?.type !== "folder") return;
    // No folder of that name here: the worker asks another page, if there is one.
    event.ports[0]?.postMessage(folders.get(event.data.name) ?? null);
  });
  // Questions that came before this page listened are answered now, rather than when it is loaded.
  navigator.serviceWorker.startMessages();
  navigator.serviceWorker.register("/folders-sw.js").catch((error: unknown) => {
    console.warn("The service worker could not be registered, photos won't show:", error);
  });
}
