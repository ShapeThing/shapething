import { datasetParam, type Dataset } from "./dataset.ts";

// The favorite graphs of each dataset, by their path in it (fileLabel), so they follow the base IRI.
// Kept in this browser, by dataset (datasetParam).
const FAVORITES_KEY = "manager:favorites";

// The example's are only in memory, as its edits are, and start with a few.
let exampleFavorites = [
  "food/recipes/recipes.ttl",
  "food/ingredients/ingredients.ttl",
  "restaurants/chefs/chef-shapes.ttl",
];

const stored = (): Record<string, string[]> => {
  try {
    return JSON.parse(localStorage.getItem(FAVORITES_KEY) ?? "{}");
  } catch {
    return {};
  }
};

export const favoritesOf = (dataset: Dataset): string[] =>
  dataset.kind === "example" ? exampleFavorites : (stored()[datasetParam(dataset)] ?? []);

export function saveFavorites(dataset: Pick<Dataset, "kind" | "id">, favorites: string[]) {
  if (dataset.kind === "example") {
    exampleFavorites = favorites;
    return;
  }
  const { [datasetParam(dataset)]: _, ...others } = stored();
  localStorage.setItem(
    FAVORITES_KEY,
    JSON.stringify(favorites.length ? { ...others, [datasetParam(dataset)]: favorites } : others),
  );
}
