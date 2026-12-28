import type { Quad, Quad_Object, Quad_Subject, Term } from "@rdfjs/types";
import { rdf, sh, type BCP47 } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { factory, termKey } from "../data-model/rdf.ts";
import type { RunQuery } from "../visualisations/runQuery.ts";

// Enough to pick an example from, also when a class has thousands of instances.
const PER_CLASS = 25;

// The classes the values of the shapes have to be of (sh:class), also those of nested shapes.
export function linkedClasses(store: RdfStore, nodeShapes: Quad_Subject[]): string[] {
  const classes = new Set<string>();
  const seen = new Set<string>();
  const visit = (shape: Term) => {
    if (shape.termType === "Literal" || seen.has(termKey(shape))) return;
    seen.add(termKey(shape));
    for (const { predicate, object } of store.getQuads(shape as Quad_Subject)) {
      if (predicate.equals(sh("class")) && object.termType === "NamedNode") {
        classes.add(object.value);
      }
      if ([sh("property"), sh("node"), sh("memberShape")].some((step) => step.equals(predicate))) {
        visit(object);
      }
      if ([sh("or"), sh("xone"), sh("and")].some((step) => step.equals(predicate))) {
        listItems(store, object).forEach(visit);
      }
    }
  };
  nodeShapes.forEach(visit);
  return [...classes].sort();
}

function listItems(store: RdfStore, list: Term): Term[] {
  const items: Term[] = [];
  let rest: Term | undefined = list;
  const seen = new Set<string>();
  while (rest && rest.termType !== "Literal" && !seen.has(termKey(rest))) {
    seen.add(termKey(rest));
    const [first] = store.getQuads(rest as Quad_Subject, rdf("first"));
    if (!first) break;
    items.push(first.object);
    rest = store.getQuads(rest as Quad_Subject, rdf("rest"))[0]?.object;
  }
  return items;
}

// What the dataset says about things the shapes can link to: other graphs than the shapes' own have them.
export async function linkedResources(
  store: RdfStore,
  nodeShapes: Quad_Subject[],
  runQuery: RunQuery,
  languages: BCP47[],
): Promise<Quad[]> {
  const classes = linkedClasses(store, nodeShapes);
  if (!classes.length) return [];
  const instances = classes.map(
    (iri) => `{ SELECT DISTINCT ?subject WHERE {
      ?subject a/<http://www.w3.org/2000/01/rdf-schema#subClassOf>* <${iri}> .
      FILTER(isIRI(?subject))
    } LIMIT ${PER_CLASS} }`,
  );
  const { rows } = await runQuery(
    `SELECT DISTINCT ?subject ?predicate ?object WHERE {
      { SELECT DISTINCT ?subject WHERE { ${instances.join(" UNION ")} } }
      ?subject ?predicate ?object .
    }`,
    languages,
  );
  return rows.map(({ subject, predicate, object }) =>
    factory.quad(
      subject as Quad_Subject,
      factory.namedNode(predicate.value),
      object as Quad_Object,
    ),
  );
}
