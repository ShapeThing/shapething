import type { NamedNode, Term } from "@rdfjs/types";
import { bestByLanguage } from "@/helpers/bestByLanguage.ts";
import { expandListOrTerm } from "@/helpers/expandListOrTerm.ts";
import { rdf, rdfs, sh, st } from "@/helpers/namespaces.ts";
import { transact } from "@/helpers/reactiveRdfStore.ts";
import type { PropertyUIElement } from "@/structure/PropertyUIElement.ts";
import type { LanguageRange } from "@/types/BCP47.ts";
import type { NodeExpression } from "@/nodeExpressions/ast.ts";
import { parseNodeExpression, shnex } from "@/nodeExpressions/parse.ts";

/**
 * A st:suggestedValues item that stands for several values at once, for example every vocabulary
 * a specification imports: `[ rdfs:label "…" ; rdf:value ( ex:a ex:b ) ]`. Picking it adds all of
 * its values.
 */
export type SuggestedBundle = {
  node: Term;
  label: string | undefined;
  values: NamedNode[];
};

const isBundle = (item: Term, shape: PropertyUIElement): boolean =>
  (item.termType === "BlankNode" || item.termType === "NamedNode") &&
  shape.shapesGraph.getQuads(item, rdf("value"), null).length > 0;

// A st:suggestedValues item that is a SHACL 1.2 node expression - a blank node keyed by a shnex:
// predicate, such as `[ shnex:pathValues ( ... ) ]`: the values it gives for the focus node are
// offered, so the suggestions can follow the data (see suggestedValuesExpressions).
const isExpression = (item: Term, shape: PropertyUIElement): boolean =>
  item.termType === "BlankNode" &&
  shape.shapesGraph
    .getQuads(item, null, null)
    .some((quad) => quad.predicate.value.startsWith(shnex("").value));

/**
 * The node expressions among the st:suggestedValues items, parsed. None with sh:in, which already
 * says what to offer. One that doesn't parse is left out (warned about).
 */
export function suggestedValuesExpressions(shape: PropertyUIElement): NodeExpression[] {
  if (shape.get(sh("in")).length > 0) return [];
  return shape.get(st("suggestedValues")).flatMap((item) => {
    if (!isExpression(item, shape)) return [];
    try {
      return [parseNodeExpression(item, shape.shapesGraph)];
    } catch (error) {
      console.warn("st:suggestedValues node expression:", error);
      return [];
    }
  });
}

/**
 * The single st:suggestedValues items, without the bundles - what a widget that only ever picks
 * one value (EnumSelectEditor, the faker generator) offers.
 */
export function suggestedSingleValues(shape: PropertyUIElement): Term[] {
  return shape
    .get(st("suggestedValues"))
    .filter((item) => !isBundle(item, shape) && !isExpression(item, shape));
}

/**
 * The IRIs and bundles st:suggestedValues offers, for the IRI editors (IRIEditor,
 * AutoCompleteEditor). Nothing when the property has sh:in, which already says what to offer.
 * Bundles only when the property can hold more than one value.
 */
export function suggestedIriOptions(
  shape: PropertyUIElement,
  languages: LanguageRange[],
): { values: NamedNode[]; bundles: SuggestedBundle[] } {
  if (shape.get(sh("in")).length > 0) return { values: [], bundles: [] };
  const items = shape.get(st("suggestedValues"));
  const maxCount = shape.get(sh("maxCount"));
  const multiValued = maxCount === undefined || maxCount > 1;

  const values: NamedNode[] = [];
  const bundles: SuggestedBundle[] = [];
  for (const item of items) {
    if (isExpression(item, shape)) continue;
    if (!isBundle(item, shape)) {
      if (item.termType === "NamedNode") values.push(item);
      continue;
    }
    if (!multiValued) continue;
    const bundleValues = shape.shapesGraph
      .getQuads(item, rdf("value"), null)
      .flatMap((quad) => expandListOrTerm(quad.object, shape.shapesGraph))
      .filter((value): value is NamedNode => value.termType === "NamedNode");
    if (bundleValues.length === 0) continue;
    const labels = shape.shapesGraph.getQuads(item, rdfs("label"), null).map((quad) => quad.object);
    bundles.push({
      node: item,
      label: bestByLanguage(labels, languages)?.value,
      values: bundleValues,
    });
  }
  return { values, bundles };
}

/**
 * A group of IRIs st:searchValues offers: an item of its list that is a plain IRI is a group of one
 * without a label, while a bundle `[ rdfs:label "…" ; rdf:value ( … ) ]` names the group its values
 * are shown under in the search results.
 */
export type SearchGroup = { label?: string; values: NamedNode[] };

/**
 * The IRIs st:searchValues offers for shui:IRIEditor: looked up in addition to the ones the graphs
 * already hold, as search results (their own group per bundle), never as the values shown before
 * the user types (see st:suggestedValues for those). Read whether or not the property has sh:in - a
 * search source is no enumeration, so sh:in does not replace it the way it does for suggestions.
 */
export function searchGroupsFor(
  shape: PropertyUIElement,
  languages: LanguageRange[],
): SearchGroup[] {
  const groups: SearchGroup[] = [];
  for (const item of shape.get(st("searchValues"))) {
    if (item.termType === "NamedNode") {
      groups.push({ values: [item] });
      continue;
    }
    if (item.termType !== "BlankNode") continue;
    const values = shape.shapesGraph
      .getQuads(item, rdf("value"), null)
      .flatMap((quad) => expandListOrTerm(quad.object, shape.shapesGraph))
      .filter((value): value is NamedNode => value.termType === "NamedNode");
    if (values.length === 0) continue;
    const labels = shape.shapesGraph.getQuads(item, rdfs("label")).map((quad) => quad.object);
    groups.push({ label: bestByLanguage(labels, languages)?.value, values });
  }
  return groups;
}

/**
 * Writes a bundle's values, as one undo step: the first into this widget's own value (`setTerm`,
 * the same as picking a single suggestion), the rest as sibling values. Values the property
 * already holds elsewhere are skipped. Returns the value this widget holds afterwards.
 */
export function applyBundle(
  shape: PropertyUIElement,
  term: Term,
  setTerm: (newTerm: Term) => void,
  values: NamedNode[],
): Term {
  const others = shape.getObjects().filter((object) => !object.equals(term));
  const missing = values.filter((value) => !others.some((object) => object.equals(value)));
  if (missing.length === 0) return term;
  const [first, ...rest] = missing;
  transact(shape.dataGraph, () => {
    if (!first.equals(term)) setTerm(first);
    for (const value of rest) shape.addObject(value);
  });
  return first;
}
