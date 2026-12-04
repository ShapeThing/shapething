// Takes the screenshots in shots.ts with a headless Chromium and writes them to
// src/assets/screenshots/{name}.png, where pages import them.
//
//   pnpm screenshots              every shot
//   pnpm screenshots influence    only the shots whose name is given
//
// A shot with a `folder` opens that folder from fixtures/ as if it was picked in the browser's folder
// dialog: its files are copied into the origin private file system and showDirectoryPicker() hands
// out that copy, so apps that work on a folder on your computer can be shown with their demo data.

import { mkdir, readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { chromium, type Page } from "playwright";
import { shots, type Shot } from "./shots.ts";

const here = import.meta.dirname;
const fixtures = join(here, "fixtures");
const output = join(here, "../../src/assets/screenshots");

async function readFolder(folder: string): Promise<Record<string, string>> {
  const root = join(fixtures, folder);
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  const files: Record<string, string> = {};
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    files[relative(root, path)] = await readFile(path, "utf8");
  }
  return files;
}

// Runs in the page before its own scripts: the folder dialog answers with the folder of the same
// name in the origin private file system.
function fakeFolderPicker(folder: string) {
  Object.defineProperty(globalThis, "showDirectoryPicker", {
    configurable: true,
    value: async () => (await navigator.storage.getDirectory()).getDirectoryHandle(folder),
  });
}

// Runs in the page: replaces the folder in the origin private file system with the given files.
async function writeFolder({ folder, files }: { folder: string; files: Record<string, string> }) {
  const root = await navigator.storage.getDirectory();
  await root.removeEntry(folder, { recursive: true }).catch(() => undefined);
  let directory = await root.getDirectoryHandle(folder, { create: true });
  for (const [path, content] of Object.entries(files)) {
    const parts = path.split("/");
    let parent = directory;
    for (const part of parts.slice(0, -1))
      parent = await parent.getDirectoryHandle(part, { create: true });
    const file = await parent.getFileHandle(parts.at(-1)!, { create: true });
    const writable = await file.createWritable();
    await writable.write(content);
    await writable.close();
  }
}

async function take(page: Page, shot: Shot) {
  if (shot.folder) {
    // The files are written on the app's own origin, the private file system is per origin.
    await page.goto(new URL(shot.url).origin);
    await page.evaluate(writeFolder, {
      folder: shot.folder.name,
      files: await readFolder(shot.folder.fixture),
    });
    await page.addInitScript(fakeFolderPicker, shot.folder.name);
  }
  await page.goto(shot.url, { waitUntil: "networkidle" });
  await shot.steps?.(page);
  if (shot.waitFor) await page.locator(shot.waitFor).first().waitFor({ timeout: 30_000 });
  // Lets images and transitions settle.
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(shot.delay ?? 500);
  const path = join(output, `${shot.name}.png`);
  if (shot.element) await page.locator(shot.element).first().screenshot({ path });
  else await page.screenshot({ path });
}

const only = process.argv.slice(2);
const selected = only.length ? shots.filter((shot) => only.includes(shot.name)) : shots;
const unknown = only.filter((name) => !shots.some((shot) => shot.name === name));
if (unknown.length) throw new Error(`No shot named ${unknown.join(", ")}`);

await mkdir(output, { recursive: true });
const browser = await chromium.launch();
let failed = 0;
for (const shot of selected) {
  // A context of its own: no storage, service workers or remembered folders from an earlier shot.
  const context = await browser.newContext({
    viewport: shot.viewport ?? { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    colorScheme: "light",
  });
  const page = await context.newPage();
  try {
    await take(page, shot);
    console.log(`✓ ${shot.name}`);
  } catch (error) {
    failed++;
    console.error(`✗ ${shot.name}: ${error instanceof Error ? error.message : error}`);
  } finally {
    await context.close();
  }
}
await browser.close();
process.exitCode = failed ? 1 : 0;
