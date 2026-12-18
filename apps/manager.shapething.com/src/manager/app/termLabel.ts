import { useLocalization } from "@fluent/react";
import type { BlankNode, Term } from "@rdfjs/types";
import {
  bestByLanguage,
  type BCP47,
  configuredLanguages,
  prefixedIri,
  termLabel as resolveTermLabel,
} from "@shapething/shacl-renderer";
import { createContext, use } from "react";
import { describeBlankNode } from "../data-model/blankNodes.ts";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { factory, type Resource } from "../data-model/rdf.ts";
import { rdfListItems } from "../data-model/rdfList.ts";
import type { RdfStore } from "rdf-stores";

// The interface languages, most preferred first.
export const LanguagesContext = createContext<BCP47[]>([]);

// The renderer's own label resolution, so a node reads the same here as in a form. `fallback`
// only applies when that finds nothing, before the prefixed name or IRI. `blankNode` names a
// blank node without either.
export function termLabel(
  term: Resource,
  { store, prefixes }: DataModel,
  languages: BCP47[],
  fallback: string | undefined,
  blankNode: string,
): string {
  const label = (node: Resource, seen: ReadonlySet<string>): string =>
    resolveTermLabel({ term: node, shapesGraph: store, languages }) ??
    (node === term ? fallback : undefined) ??
    (node.termType === "BlankNode"
      ? (classExpressionLabel(store, node, seen, label) ?? blankNode)
      : (prefixedIri(node, prefixes) ?? node.value));
  return label(term, new Set());
}

const OWL = "http://www.w3.org/2002/07/owl#";
const RDF = "http://www.w3.org/1999/02/22-rdf-syntax-ns#";
// XML Schema's facets as Manchester syntax writes them; the others go by their own name.
const FACETS: Record<string, string> = {
  minInclusive: "≥",
  minExclusive: ">",
  maxInclusive: "≤",
  maxExclusive: "<",
};
// An anonymous OWL class read out, e.g. `Concept ∪ Label` or `status some Concept`: the boolean
// connectives as set symbols, restrictions in Manchester syntax's keywords. Undefined for any other
// blank node.
function classExpressionLabel(
  store: RdfStore,
  node: BlankNode,
  seen: ReadonlySet<string>,
  label: (node: Resource, seen: ReadonlySet<string>) => string,
): string | undefined {
  if (seen.has(node.value)) return "…";
  const inner = new Set(seen).add(node.value);
  const object = (predicate: string) =>
    store.getQuads(node, factory.namedNode(`${OWL}${predicate}`))[0]?.object;
  const part = (term: Term): string => {
    if (term.termType === "Literal") {
      // Numbers and such as they are, text quoted.
      const text = term.language || /#(string|langString)$/.test(term.datatype.value);
      return text ? JSON.stringify(term.value) : term.value;
    }
    if (term.termType !== "NamedNode" && term.termType !== "BlankNode") return term.value;
    const text = label(term, inner);
    // A nested connective keeps its own parentheses.
    return term.termType === "BlankNode" && / [∪∩] /.test(text) ? `(${text})` : text;
  };

  const union = object("unionOf");
  if (union) return rdfListItems(store, union).map(part).join(" ∪ ");
  const intersection = object("intersectionOf");
  if (intersection) return rdfListItems(store, intersection).map(part).join(" ∩ ");
  const complement = object("complementOf");
  if (complement) return `¬${part(complement)}`;
  const oneOf = object("oneOf");
  if (oneOf) return `{ ${rdfListItems(store, oneOf).map(part).join(", ")} }`;
  const datatypeComplement = object("datatypeComplementOf");
  if (datatypeComplement) return `¬${part(datatypeComplement)}`;
  const datatype = object("onDatatype");
  if (datatype) {
    const facets = rdfListItems(store, object("withRestrictions") ?? factory.namedNode(`${RDF}nil`))
      .flatMap((facet) => store.getQuads(facet as Resource))
      .map(({ predicate, object: value }) => {
        const facet = predicate.value.slice(predicate.value.search(/[^#/]*$/));
        return `${FACETS[facet] ?? facet} ${part(value)}`;
      });
    return `${part(datatype)}[${facets.join(", ")}]`;
  }

  // owl:onProperties: an n-ary data restriction's list of properties.
  const property = object("onProperty");
  const properties = object("onProperties");
  if (!property && !properties) return undefined;
  const onProperty = property
    ? part(property)
    : `(${rdfListItems(store, properties!).map(part).join(", ")})`;
  if (object("hasSelf")) return `${onProperty} Self`;
  const qualifier = object("onClass") ?? object("onDataRange");
  const qualified = qualifier ? ` ${part(qualifier)}` : "";
  const restrictions: [string, string][] = [
    ["someValuesFrom", "some"],
    ["allValuesFrom", "only"],
    ["hasValue", "value"],
  ];
  for (const [predicate, keyword] of restrictions) {
    const value = object(predicate);
    if (value) return `${onProperty} ${keyword} ${part(value)}`;
  }
  const cardinalities: [string, string][] = [
    ["cardinality", "exactly"],
    ["qualifiedCardinality", "exactly"],
    ["minCardinality", "min"],
    ["minQualifiedCardinality", "min"],
    ["maxCardinality", "max"],
    ["maxQualifiedCardinality", "max"],
  ];
  for (const [predicate, keyword] of cardinalities) {
    const value = object(predicate);
    if (value) return `${onProperty} ${keyword} ${value.value}${qualified}`;
  }
  return undefined;
}

export function useTermLabel(): (term: Resource, fallback?: string) => string {
  const dataModel = useDataModel();
  const languages = use(LanguagesContext);
  const { l10n } = useLocalization();
  return (term, fallback) =>
    termLabel(term, dataModel, languages, fallback, l10n.getString("blank-node"));
}

// The best match among literals that aren't labels (e.g. sh:message), by the same languages.
export function useBestByLanguage(): (values: Term[]) => Term | undefined {
  const { store } = useDataModel();
  const languages = use(LanguagesContext);
  return (values) => bestByLanguage(values, configuredLanguages(store, languages));
}

// A tooltip: the full IRI, or a blank node's content.
export function termTitle(term: Resource, { store }: DataModel): string {
  return term.termType === "BlankNode" ? describeBlankNode(store, term) : term.value;
}
