import type { NamedNode } from "@rdfjs/types";
import { sh } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { withLiteral } from "../data-model/editGraphs.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import type { Resource } from "../data-model/rdf.ts";
import { splitConstruct } from "../data-model/selectClause.ts";

// The properties a saved query's text is in, by the kind of query it is, as in SHACL.
export const queryForms: NamedNode[] = [sh("select"), sh("construct")];

// The one a text belongs in: what doesn't say it is a CONSTRUCT query is a SELECT one.
export const queryFormOf = (text: string): NamedNode =>
  splitConstruct(text) ? sh("construct") : sh("select");

// The text of a saved query, and the property it is in.
export function savedQuery(
  store: RdfStore,
  query: Resource,
): { text: string; form: NamedNode } | undefined {
  for (const form of queryForms) {
    const text = store.getQuads(query, form)[0]?.object.value;
    if (text) return { text, form };
  }
  return undefined;
}

// The data model with `text` as the query's, in the property for its kind and in no other.
export function withQueryText(dataModel: DataModel, query: Resource, text: string): DataModel {
  const form = queryFormOf(text);
  return queryForms.reduce(
    (model, each) => withLiteral(model, query, each, each.equals(form) ? text : ""),
    dataModel,
  );
}
