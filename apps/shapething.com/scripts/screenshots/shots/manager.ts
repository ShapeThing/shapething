// Screenshots of manager.shapething.com, shown on /examples. Each opens a page of the Manager's own
// example, a made-up collection of recipes (public/example in apps/manager.shapething.com).

import type { Page } from "playwright";
import type { Shot } from "../shots.ts";

// A graph of the example, by its file, on one of the Manager's pages.
const example = (file?: string, page = "/") =>
  `https://manager.shapething.com/?dataset=example${file ? `&file=${file}#${page}` : ""}`;

const recipeShapes = "food/recipes/recipe-shapes.ttl";

// A page can be kept alive behind the one that is open, with the same buttons.
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).filter({ visible: true }).first();

export const managerShots: Shot[] = [
  {
    // The property shapes of the Recipe shape, the first one opened.
    name: "app-manager",
    url: example(recipeShapes, "/shapes/managed/shape/ka:RecipeShape/properties"),
    waitFor: "text=Property Shape",
    delay: 1500,
  },
  {
    // The dataset's own page: what it is about, and its graphs with what each is.
    name: "app-manager-overview",
    url: example(),
    waitFor: "role=treeitem[name=/^Recipes/]",
    delay: 1500,
  },
  {
    // A recipe opened through its shapes, between the others and the filters made from the same shapes.
    name: "app-manager-resources",
    url: example("food/recipes/recipes.ttl", "/data/recipe:miso-soup"),
    waitFor: ".st-manager__facets >> text=Vegetarian",
    delay: 2500,
  },
  {
    // The Graph tab of the sidebar, shown over the page.
    name: "app-manager-graph",
    url: example("restaurants/chefs/career-model.ttl"),
    steps: async (page) => {
      await page.getByRole("tab", { name: "Graph" }).click();
      await button(page, "Show the graph over the page").click();
      await page.locator(".st-graph__node").first().waitFor();
      await button(page, "Fit the graph").click();
    },
    waitFor: ".st-graph__node",
    delay: 2000,
  },
  {
    // The form to edit a property shape, itself made from shapes.
    name: "app-manager-edit",
    url: example(recipeShapes, "/shapes/managed/shape/ka:RecipeShape/properties"),
    steps: async (page) => {
      // The first property is opened, its name in the hash.
      await page.waitForURL(/\/properties\/[^/]+$/);
      await page.evaluate(() => (location.hash += "/edit"));
    },
    waitFor: "dialog[open] >> text=Value type",
    delay: 1500,
  },
  {
    // A visualisation of a saved query: the guests of each restaurant through the year.
    name: "app-manager-chart",
    url: example("visualisations/kitchen-figures.ttl", "/data/viz:guests-chart"),
    waitFor: "text=Maison Vellacourt",
    delay: 1500,
  },
];
