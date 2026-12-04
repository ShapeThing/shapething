// Screenshots of influence.shapething.com, shown on /examples. The URL is the state of the app, see
// the README of the app: the path is the chain of opened people, the hash the modal.

import type { Page } from "playwright";
import type { Shot } from "../shots.ts";

// The modal of an entity shows a thinking figure until all it shows has come in from Wikidata.
async function modalLoaded(page: Page) {
  await page.locator(".entity-modal").waitFor({ timeout: 60_000 });
  await page.locator(".thinking").first().waitFor({ state: "detached", timeout: 60_000 });
  await noErrors(page);
}

// Wikidata sometimes refuses a query; the shot is then taken again rather than showing the error.
async function noErrors(page: Page) {
  if (await page.getByText("data source is unavailable").count())
    throw new Error("Wikidata did not answer every query, take the shot again");
}

// Plato and Aristotle.
const chain = "https://influence.shapething.com/Q859,Q868";

export const influenceShots: Shot[] = [
  {
    name: "app-influence",
    url: chain,
    delay: 2000,
  },
  {
    name: "app-influence-search",
    url: "https://influence.shapething.com/",
    steps: async (page) => {
      await page
        .getByRole("searchbox")
        .or(page.locator(".search-form__input"))
        .first()
        .fill("Simone");
    },
    waitFor: ".search-dropdown__results",
    delay: 2000,
  },
  {
    name: "app-influence-person",
    // The modal is opened after the page has loaded: its images keep the network busy.
    url: chain,
    steps: async (page) => {
      await page.evaluate(() => (location.hash = "#Q868"));
      await modalLoaded(page);
    },
    delay: 3000,
  },
  {
    name: "app-influence-ideas",
    // The modal is opened after the page has loaded: its images keep the network busy.
    url: chain,
    steps: async (page) => {
      await page.evaluate(() => (location.hash = "#Q868/ideas"));
      await modalLoaded(page);
    },
    delay: 3000,
  },
  {
    name: "app-influence-timeline",
    // Kant, Schopenhauer, Nietzsche and Heidegger: a longer chain, each influenced by the one before.
    url: "https://influence.shapething.com/Q9312,Q38193,Q9358,Q48301#timeline",
    steps: async (page) => {
      await page.locator(".thinking").first().waitFor({ state: "detached", timeout: 60_000 });
      await noErrors(page);
    },
    waitFor: "dialog[open], [role=dialog]",
    delay: 3000,
  },
];
