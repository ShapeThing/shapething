import { datasetParam, type Dataset } from "./dataset.ts";

// The pages about a dataset itself, besides the list of its graphs: how the graphs depend on each other, and
// a query over all of them.
export const views = ["dependencies", "query"] as const;
export type View = (typeof views)[number];

// file is the path of the data model in the dataset, not its graph name, so it follows the base IRI.
// Without a file, view is a page about the dataset itself.
export type Params = { dataset?: Dataset; file?: string; view?: View };

export const paramsQuery = (params: Params) => {
  const search = new URLSearchParams();
  if (params.dataset) search.set("dataset", datasetParam(params.dataset));
  if (params.file) search.set("file", params.file);
  if (params.view) search.set("view", params.view);
  return search.size ? `?${search}` : "";
};
