import type { Term } from "@rdfjs/types";
import { select } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { factory, termKey, type Resource } from "../data-model/rdf.ts";
import { cached } from "../data-model/storeCache.ts";
import { sparqlTerm, type Hierarchy } from "./roles.ts";

// A row of a hierarchy's tree: a node, whether there are nodes below it, and the label it is
// sorted by among its siblings.
export type HierarchyRow = { term: Resource; hasChildren: boolean; sortLabel?: string };

// Without a shui:LabelRole, what most data names its things with.
const defaultLabel =
  "<http://www.w3.org/2004/02/skos/core#prefLabel>|<http://www.w3.org/2000/01/rdf-schema#label>";
const labelPath = (hierarchy: Hierarchy) => hierarchy.label ?? defaultLabel;

// An instance of the hierarchy's classes: only those are in its tree, so a link to something else
// (another kind of thing, or a mapping to another vocabulary) leads nowhere in it.
const member = (variable: string, { classes }: Hierarchy) =>
  `?${variable} a ?${variable}Class . FILTER(?${variable}Class IN (${classes.map(sparqlTerm).join(", ")}))`;

// The rows a query yields, with whether each has children and its sort label: in `language` if it
// has one, else any.
const rowsQuery = (hierarchy: Hierarchy, where: string) => `
SELECT ?node (MAX(?has) AS ?hasChildren) (COALESCE(MIN(?preferred), MIN(?other)) AS ?sortLabel) WHERE {
  ${where}
  FILTER(isIRI(?node) || isBlank(?node))
  BIND(IF(EXISTS { ?child ${hierarchy.up} ?node . ${member("child", hierarchy)} }, 1, 0) AS ?has)
  OPTIONAL { ?node ${labelPath(hierarchy)} ?preferred FILTER(langMatches(lang(?preferred), ?language)) }
  OPTIONAL { ?node ${labelPath(hierarchy)} ?other }
}
GROUP BY ?node`;

const noParent = (hierarchy: Hierarchy) =>
  `FILTER NOT EXISTS { ?node ${hierarchy.up} ?above . ${member("above", hierarchy)} }`;

const toRows = (rows: Record<string, Term>[]): HierarchyRow[] =>
  rows
    .map((row) => ({
      term: row.node as Resource,
      hasChildren: row.hasChildren?.value === "1",
      sortLabel: row.sortLabel?.value,
    }))
    .sort((a, b) =>
      a.sortLabel === b.sortLabel
        ? a.term.value.localeCompare(b.term.value)
        : a.sortLabel === undefined
          ? 1
          : b.sortLabel === undefined
            ? -1
            : a.sortLabel.localeCompare(b.sortLabel),
    );

const hierarchyKey = (hierarchy: Hierarchy) => `${termKey(hierarchy.shape)} ${hierarchy.up}`;

// The rows below `parent`, or the top rows without one: what the root role names a top of,
// without a parent in the tree; else, or when nothing has a root, everything without a parent.
// Per store, so an edit loads them again.
export function levelOf(
  store: RdfStore,
  hierarchy: Hierarchy,
  language: string,
  parent?: Resource,
): Promise<HierarchyRow[]> {
  const key = `hierarchy ${hierarchyKey(hierarchy)} ${language} ${parent ? termKey(parent) : ""}`;
  return cached(store, key, async () => {
    const bindings = { language: factory.literal(language) };
    if (parent) {
      const query = rowsQuery(
        hierarchy,
        `?node ${hierarchy.up} ?parent . ${member("node", hierarchy)}`,
      );
      return toRows(await select(query, store, { ...bindings, parent }));
    }
    if (hierarchy.root) {
      const query = rowsQuery(
        hierarchy,
        `?node ${hierarchy.root} ?anyTop . ${member("node", hierarchy)} ${noParent(hierarchy)}`,
      );
      const roots = toRows(await select(query, store, bindings));
      if (roots.length > 0) return roots;
    }
    const query = rowsQuery(hierarchy, `${member("node", hierarchy)} ${noParent(hierarchy)}`);
    return toRows(await select(query, store, bindings));
  });
}

// What a row shows besides its place: its labels, in every language (the row picks one), and how
// many rows are below it. Loaded for the rows on screen only, a batch at a time (details.ts).
export type RowDetails = { labels: Term[]; count: number };

export async function detailsOf(
  store: RdfStore,
  hierarchy: Hierarchy,
  terms: Resource[],
): Promise<Map<string, RowDetails>> {
  const details = new Map<string, RowDetails>(
    terms.map((term) => [termKey(term), { labels: [], count: 0 }]),
  );
  const named = terms.filter((term) => term.termType === "NamedNode").map(sparqlTerm);
  if (named.length === 0) return details;
  const values = `VALUES ?node { ${named.join(" ")} }`;
  const [labels, counts] = await Promise.all([
    select(`SELECT ?node ?label WHERE { ${values} ?node ${labelPath(hierarchy)} ?label }`, store),
    select(
      `SELECT ?node (COUNT(DISTINCT ?child) AS ?count) WHERE {
        ${values} ?child ${hierarchy.up} ?node . ${member("child", hierarchy)}
      } GROUP BY ?node`,
      store,
    ),
  ]);
  for (const { node, label } of labels) details.get(termKey(node as Resource))?.labels.push(label!);
  for (const { node, count } of counts) {
    const entry = details.get(termKey(node as Resource));
    if (entry) entry.count = Number(count!.value);
  }
  return details;
}
