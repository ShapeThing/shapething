// Serves the files of the opened folders at their base IRI, /folders/{folder}/ (see addressBook.ts),
// so a photo next to the contact files has an address an <img> can load: <ada-lovelace.jpg> in
// contacts/ada-lovelace.ttl is /folders/{folder}/contacts/ada-lovelace.jpg.
//
// Speaks what the renderer's st:FileUploadEditor expects of its st:uploadUrl, as the 0.x
// shacl-renderer's storage-service-worker did:
// - POST to a folder, a multipart form of "files": writes them there, answers their URLs (JSON).
//   The page that uploaded them is told too ({ type: "uploaded", urls }): it deletes the ones it
//   doesn't save a link to (see EditDialog in App.tsx).
// - GET a file: the file.
// - DELETE a file: removes it.
//
// The folder handles are the ones LocalStore keeps in IndexedDB (idb-keyval), by folder name.
// Permission to read and write is given in the page; the worker only uses it, it can't ask.

const PREFIX = "/folders/";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

// idb-keyval's default store. Created as idb-keyval does, should the worker be first to open it.
function keyval(read) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("keyval-store");
    open.onupgradeneeded = () => open.result.createObjectStore("keyval");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const request = read(open.result.transaction("keyval").objectStore("keyval"));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    };
  });
}

// The folder of that name: kept under its name, or under the name it was opened by.
async function folderHandle(name) {
  const isFolder = (value) => value?.kind === "directory" && value.name === name;
  const byName = await keyval((store) => store.get(name));
  if (isFolder(byName)) return byName;
  return (await keyval((store) => store.getAll())).find(isFolder);
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** The folder and the path in it, by name, of a URL under /folders/. */
async function locate(url) {
  const [folderName, ...path] = url.pathname
    .slice(PREFIX.length)
    .split("/")
    .map(decodeURIComponent);
  if (path.some((part) => part === "." || part === ".." || part.includes("\\"))) {
    throw new HttpError(400, "Not a path in the folder");
  }
  const folder = await folderHandle(folderName);
  if (!folder) throw new HttpError(404, `No folder ${folderName} is opened`);
  if ((await folder.queryPermission({ mode: "readwrite" })) !== "granted") {
    throw new HttpError(403, `Open ${folderName} in the address book first`);
  }
  return { folder, path };
}

async function directoryAt(folder, parts, create) {
  let directory = folder;
  for (const part of parts) directory = await directory.getDirectoryHandle(part, { create });
  return directory;
}

const exists = (directory, name) =>
  directory.getFileHandle(name).then(
    () => true,
    () => false,
  );

// The file's own name, or with -2, -3, ... before its extension when that is taken.
async function freeName(directory, fileName) {
  const name = fileName.replace(/[/\\]/g, "-").trim() || "file";
  const dot = name.lastIndexOf(".");
  const [stem, extension] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
  let candidate = name;
  for (let number = 2; await exists(directory, candidate); number++) {
    candidate = `${stem}-${number}${extension}`;
  }
  return candidate;
}

async function upload(request, url, clientId) {
  const { folder, path } = await locate(url);
  // A POST is to a folder: /folders/{folder}/contacts/.
  const directory = await directoryAt(folder, path.filter(Boolean), true);
  const urls = [];
  for (const file of (await request.formData()).getAll("files")) {
    if (typeof file === "string") continue;
    const name = await freeName(directory, file.name);
    const writable = await (await directory.getFileHandle(name, { create: true })).createWritable();
    await writable.write(file);
    await writable.close();
    urls.push(new URL(encodeURIComponent(name), url.href.endsWith("/") ? url : `${url}/`).href);
  }
  const client = clientId && (await self.clients.get(clientId));
  client?.postMessage({ type: "uploaded", urls });
  return Response.json(urls);
}

async function serve(_request, url) {
  const { folder, path } = await locate(url);
  const name = path.pop();
  try {
    const file = await (
      await (await directoryAt(folder, path, false)).getFileHandle(name)
    ).getFile();
    return new Response(file, {
      headers: {
        "Content-Type": file.type || "application/octet-stream",
        "Cache-Control": "no-cache",
      },
    });
  } catch {
    throw new HttpError(404, "No such file");
  }
}

async function remove(_request, url) {
  const { folder, path } = await locate(url);
  const name = path.pop();
  await (await directoryAt(folder, path, false)).removeEntry(name);
  return Response.json({ success: true });
}

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(PREFIX)) return;
  const { method } = event.request;
  const handle = { POST: upload, GET: serve, DELETE: remove }[method];
  if (!handle) return;
  event.respondWith(
    handle(event.request, url, event.clientId).catch(
      (error) => new Response(String(error.message ?? error), { status: error.status ?? 500 }),
    ),
  );
});
