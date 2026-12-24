import type { RdfStore } from "rdf-stores";
import type { Resource } from "../data-model/rdf.ts";
import { st } from "../hierarchy/roles.ts";

// Why a chart can't be drawn: a message id.
export type Problem = { problem: string; vars?: Record<string, string | number> };

// The column of a query's result a chart names with one of its properties, such as st:valueColumn: as a
// query writes it too, ?name.
export const columnNamed = (store: RdfStore, chart: Resource, property: string) =>
  store.getQuads(chart, st(property))[0]?.object.value.trim().replace(/^[?$]/, "") || undefined;

// The column that says what the things of another are called: ?recipeLabel of ?recipe.
export const labelOf = (column: string) => `${column}Label`;
