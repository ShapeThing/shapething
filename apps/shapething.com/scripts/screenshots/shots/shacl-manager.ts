// Screenshots of shacl-manager.shapething.com, shown on /examples. Each opens the made-up recipes
// data in fixtures/recipes-model: its data model in model.ttl, or its data graph in data.ttl.

import type { Page } from "playwright";
import type { Shot } from "../shots.ts";

const url = "https://shacl-manager.shapething.com/";
const folder = { fixture: "recipes-model", name: "recipes-model" };

// Opens the folder and its data model, model.ttl.
async function openModel(page: Page) {
  await page.getByRole("button", { name: "Open a folder…" }).click();
  await page.getByRole("treeitem", { name: /^model\b/ }).click();
  await page.getByRole("heading", { name: "Recipes and chefs" }).waitFor();
}

// Opens the folder and its data graph, data.ttl, which links the data model: the manager shows it
// with the Resources tree its shapes graph describes.
async function openData(page: Page) {
  await page.getByRole("button", { name: "Open a folder…" }).click();
  await page.getByRole("treeitem", { name: /^data\b/ }).click();
  await page.getByRole("heading", { name: "Resources" }).waitFor();
}

// Opens a row of the Resources tree by its label, and waits for `child` to load below it.
async function expand(page: Page, label: string, child: string) {
  const row = page
    .locator(".st-hierarchy__line")
    .filter({ has: page.locator(".st-hierarchy__label", { hasText: new RegExp(`^${label}$`) }) });
  await row.locator(".st-hierarchy__toggle").click();
  await page.locator(".st-hierarchy__label", { hasText: new RegExp(`^${child}$`) }).waitFor();
}

// The manager keeps its route in the hash, after the project and file in the query.
async function route(page: Page, hash: string) {
  await page.evaluate((hash) => (location.hash = hash), hash);
}

export const shaclManagerShots: Shot[] = [
  {
    // The property shapes of the Recipe shape, the first one opened.
    name: "app-shacl-manager",
    url,
    folder,
    steps: async (page) => {
      await openModel(page);
      await route(page, "#/shapes/managed/shape/ex:RecipeShape/properties");
    },
    waitFor: "text=Property Shape",
    delay: 1500,
  },
  {
    // The data model's own page: its shapes and classes counted.
    name: "app-shacl-manager-overview",
    url,
    folder,
    steps: openModel,
    delay: 1500,
  },
  {
    // The data graph's own page: its resources in the hierarchy the shapes' roles describe, with a
    // recipe opened through its shapes.
    name: "app-shacl-manager-resources",
    url,
    folder,
    steps: async (page) => {
      await openData(page);
      await expand(page, "European", "French");
      await expand(page, "French", "Bouillabaisse");
      await page.locator(".st-hierarchy__item", { hasText: /^Bouillabaisse$/ }).click();
    },
    waitFor: "text=Recipe name",
    delay: 1500,
  },
  {
    // The Graph tab of the sidebar, shown over the page.
    name: "app-shacl-manager-graph",
    url,
    folder,
    steps: async (page) => {
      await openModel(page);
      await page.getByRole("tab", { name: "Graph" }).click();
      await page.getByRole("button", { name: "Show the graph over the page" }).click();
    },
    waitFor: "text=Not connected in this view",
    delay: 2000,
  },
  {
    // The form to edit a property shape, itself made from shapes.
    name: "app-shacl-manager-edit",
    url,
    folder,
    steps: async (page) => {
      await openModel(page);
      await route(page, "#/shapes/managed/shape/ex:RecipeShape/properties");
      // The first property is opened, its blank node in the hash.
      await page.waitForURL(/\/properties\/[^/]+$/);
      await page.evaluate(() => (location.hash += "/edit"));
    },
    waitFor: "dialog[open] >> text=Value type",
    delay: 1500,
  },
  {
    // A chef generated from the Chef shape, in the form the shape makes, with its validation.
    name: "app-shacl-manager-preview",
    url,
    folder,
    steps: async (page) => {
      await openModel(page);
      await route(page, "#/shapes/managed/shape/ex:ChefShape/meta");
      await page.getByRole("heading", { name: /Chef/ }).first().waitFor();
      // The page the manager keeps alive behind this one has a More actions button too.
      await page
        .getByRole("button", { name: "More actions" })
        .filter({ visible: true })
        .first()
        .click();
      await page
        .getByRole("button", { name: "Preview", exact: true })
        .filter({ visible: true })
        .first()
        .click();
      await page
        .getByRole("tab", { name: "Edit", exact: true })
        .filter({ visible: true })
        .first()
        .click();
    },
    // Tall enough for the whole form, so the buttons at the bottom of the dialog cover no field.
    viewport: { width: 1440, height: 1250 },
    waitFor: "text=Signature cuisine",
    delay: 2000,
  },
];
