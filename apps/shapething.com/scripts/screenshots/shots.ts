// The screenshots used on the website, taken by screenshots.ts. The shots of each app are in
// shots/{app}.ts. Add one for a new page or doc, then run `pnpm screenshots {name}` and import
// src/assets/screenshots/{name}.png.

import type { Page } from "playwright";
import { addressbookShots } from "./shots/addressbook.ts";
import { influenceShots } from "./shots/influence.ts";
import { shaclManagerShots } from "./shots/shacl-manager.ts";

export type Shot = {
  // The file name, without .png.
  name: string;
  url: string;
  // Defaults to 1440 × 900, taken at twice the pixel density.
  viewport?: { width: number; height: number };
  // A folder in fixtures/, opened when the app asks for a folder, under the name the app shows.
  folder?: { fixture: string; name: string };
  // What to do after the page has loaded, such as opening the folder.
  steps?: (page: Page) => Promise<void>;
  // A selector to wait for before the screenshot is taken.
  waitFor?: string;
  // Milliseconds to wait at the end, for animations. Defaults to 500.
  delay?: number;
  // A selector of one part of the page to take instead of the viewport, to show a detail up close.
  element?: string;
};

export const shots: Shot[] = [...shaclManagerShots, ...influenceShots, ...addressbookShots];
