// Screenshots of addressbook.shapething.com, shown on /examples.

import type { Page } from "playwright";
import type { Shot } from "../shots.ts";

const url = "https://addressbook.shapething.com/";
const folder = { fixture: "address-book", name: "Address book" };

// Whether every photo in the list has loaded. They are served by the app's service worker, which
// may not have the folder yet when the list first asks for them.
const photosLoaded = (page: Page) =>
  page
    .waitForFunction(
      () => {
        const images = [...document.querySelectorAll<HTMLImageElement>(".people__list img")];
        return (
          images.length > 0 && images.every((image) => image.complete && image.naturalWidth > 0)
        );
      },
      undefined,
      { timeout: 10_000 },
    )
    .then(() => true)
    .catch(() => false);

// Opens the fixture folder and waits for the list of people with their photos. When the photos
// did not load, the page is loaded again, which opens the folder again.
const open = async (page: Page) => {
  await page.evaluate(() => navigator.serviceWorker?.ready);
  await page.getByRole("button", { name: "Open a folder" }).click();
  await page.locator(".people__list").waitFor();
  for (let attempt = 0; attempt < 3 && !(await photosLoaded(page)); attempt++) {
    await page.reload({ waitUntil: "networkidle" });
    await page.evaluate(() => navigator.serviceWorker?.ready);
    // The app opens the folder of the last visit itself, or lists it to open.
    const reopen = page.getByRole("button", { name: folder.name, exact: true });
    const list = page.locator(".people__list");
    await reopen.or(list).first().waitFor();
    if (await reopen.isVisible()) await reopen.click();
    await list.waitFor();
  }
};

// Opens a person in the list by their file name, as clicking their row does.
const openPerson = async (page: Page, file: string) => {
  await page.locator(`li[data-resource$="/contacts/${file}"] .st-list__open`).click();
};

export const addressbookShots: Shot[] = [
  {
    name: "app-addressbook",
    url,
    folder,
    steps: open,
    waitFor: ".people__list",
  },
  {
    // A person opened in the list, shown through the contact shape.
    name: "app-addressbook-contact",
    url,
    folder,
    steps: async (page) => {
      await open(page);
      await openPerson(page, "lena-brandt");
    },
    delay: 1500,
  },
  {
    // The form to edit a person, made from the contact shape in the folder.
    name: "app-addressbook-edit",
    url,
    folder,
    steps: async (page) => {
      await open(page);
      await openPerson(page, "lena-brandt");
      await page.getByRole("button", { name: "Edit" }).first().click();
      await page.locator("dialog[open]").waitFor();
    },
    // Tall enough for the name and contact fields of the form, without the page behind it.
    viewport: { width: 1440, height: 1200 },
    element: "dialog[open]",
    delay: 1500,
  },
  {
    name: "app-addressbook-birthdays",
    url,
    folder,
    steps: async (page) => {
      await open(page);
      await page.getByRole("button", { name: "Birthdays" }).click();
      await page.locator(".birthdays").waitFor();
    },
    delay: 1500,
  },
  {
    // Search goes through everything in the contact files: part of a company name finds the
    // people who work there.
    name: "app-addressbook-search",
    url,
    folder,
    steps: async (page) => {
      await open(page);
      await page.getByLabel("Find someone").fill("bright");
      await page.getByText("2 people match").waitFor();
    },
    delay: 1500,
  },
];
