// Screenshots of shacl-manager.shapething.com, shown on /examples. Each opens the made-up recipes
// data model in fixtures/recipes-model.

import type { Page } from "playwright";
import type { Shot } from "../shots.ts";

const url = "https://shacl-manager.shapething.com/";
const folder = { fixture: "recipes-model", name: "recipes-model" };

// Opens the folder and its data model, model.ttl.
async function openModel(page: Page) {
  await page.getByRole("button", { name: "Open a folder…" }).click();
  await page.getByRole("treeitem", { name: "model.ttl" }).click();
  await page.getByRole("heading", { name: "Recipes and chefs" }).waitFor();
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
    // The Graph tab of the sidebar, shown over the page.
    name: "app-shacl-manager-graph",
    url,
    folder,
    steps: async (page) => {
      await openModel(page);
      await page.getByRole("tab", { name: "Graph" }).click();
      await page.getByRole("button", { name: "Show the graph over the page" }).click();
    },
    waitFor: "text=Without relations",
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
      await page.getByRole("button", { name: "More actions" }).first().click();
      await page.getByRole("button", { name: "Preview this Shape only" }).first().click();
      await page.getByRole("tab", { name: "Edit", exact: true }).click();
    },
    // Tall enough for the whole form, so the buttons at the bottom of the dialog cover no field.
    viewport: { width: 1440, height: 1250 },
    waitFor: "text=Signature cuisine",
    delay: 2000,
  },
];
