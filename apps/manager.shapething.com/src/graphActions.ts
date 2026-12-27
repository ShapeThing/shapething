import type { NamedNode, Quad, Term } from "@rdfjs/types";
import { DataFactory } from "n3";
import type { Dataset } from "./dataset.ts";
import { isQueryPredicate } from "./manager/index.tsx";

// The graph would get the name of another one.
export class GraphExistsError extends Error {
  constructor() {
    super("There is a graph by that name already.");
    this.name = "GraphExistsError";
  }
}

// The quads with `to` wherever they name the graph `from`: as a term, or in the text of a query. Undefined
// when they don't. What is in the graph keeps its IRI, also one that starts with the graph's: it is a
// name others, outside the dataset too, may know it by.
export function withGraphRenamed(
  quads: Quad[],
  from: NamedNode,
  to: NamedNode,
): Quad[] | undefined {
  let changed = false;
  const renamed = <T extends Term>(term: T, predicate?: Term): T => {
    let next: Term = term;
    if (term.equals(from)) next = to;
    else if (term.termType === "Quad") {
      const { subject, predicate, object } = term as unknown as Quad;
      next = DataFactory.quad(
        renamed(subject),
        renamed(predicate),
        renamed(object),
      ) as unknown as Term;
      if (next.equals(term)) return term;
    } else if (term.termType === "Literal" && predicate && isQueryPredicate(predicate)) {
      const text = term.value.replaceAll(`<${from.value}>`, () => `<${to.value}>`);
      if (text !== term.value) next = DataFactory.literal(text, term.language || term.datatype);
    }
    if (next !== term) changed = true;
    return next as T;
  };
  const result = quads.map((quad) =>
    DataFactory.quad(
      renamed(quad.subject),
      renamed(quad.predicate),
      renamed(quad.object, quad.predicate),
      quad.graph,
    ),
  );
  return changed ? result : undefined;
}

// Gives a graph another name, and has the other graphs of the dataset name it by that. The old one goes last:
// when something fails before that, nothing is lost.
export async function renameGraph(dataset: Dataset, from: NamedNode, to: NamedNode) {
  if (from.equals(to)) return;
  if (await dataset.hasGraph(to)) throw new GraphExistsError();
  // Read before anything is written: one that can't be read stops it here.
  const graphs = await Promise.all(
    (await dataset.listGraphs()).map(async (file) => ({
      file,
      quads: await dataset.readGraph(file),
    })),
  );
  const own = graphs.find(({ file }) => file.equals(from))?.quads ?? [];
  const moved = (withGraphRenamed(own, from, to) ?? own).map(({ subject, predicate, object }) =>
    DataFactory.quad(subject, predicate, object, to),
  );
  await dataset.saveGraph(to, [], moved, await dataset.prefixes(from));
  for (const { file, quads } of graphs) {
    if (file.equals(from)) continue;
    const next = withGraphRenamed(quads, from, to);
    if (next) await dataset.saveGraph(file, quads, next);
  }
  await dataset.deleteGraph(from);
}
