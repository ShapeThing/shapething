import type { Term } from "@rdfjs/types";
import type { DataModel } from "./loadDataModel.ts";
import { factory, type Resource } from "./rdf.ts";
import type { TreeNode } from "./tree.ts";
import * as conventions from "./vocabularyConventions.ts";

const owlDeprecated = factory.namedNode("http://www.w3.org/2002/07/owl#deprecated");
// RDA's way, see vocabularyConventions.ts.
const regapStatus = factory.namedNode(conventions.regapStatus);
const regStatusDeprecated = factory.namedNode(conventions.regStatusDeprecated);

const isTrue = (term: Term) =>
  term.termType === "Literal" && (term.value === "true" || term.value === "1");

// Whether a term is deprecated: owl:deprecated true, or RDA's status Deprecated.
export function isDeprecated({ store }: Pick<DataModel, "store">, term: Resource): boolean {
  return (
    store.getQuads(term, owlDeprecated).some((quad) => isTrue(quad.object)) ||
    store.getQuads(term, regapStatus, regStatusDeprecated).length > 0
  );
}

// Whether the Status chips show a term: the Current chip the ones that aren't deprecated, the
// Deprecated chip the rest.
export const matchesStatus = (
  dataModel: Pick<DataModel, "store">,
  toggles: { current: boolean; deprecated: boolean },
  term: Resource,
): boolean => (isDeprecated(dataModel, term) ? toggles.deprecated : toggles.current);

// Whether any node in the trees is deprecated.
export const hasDeprecated = (dataModel: Pick<DataModel, "store">, nodes: TreeNode[]): boolean =>
  nodes.some(
    (node) => isDeprecated(dataModel, node.term) || hasDeprecated(dataModel, node.children),
  );
