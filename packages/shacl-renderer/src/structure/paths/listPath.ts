import { rdf } from "@/helpers/namespaces.ts";
import { isWritablePath } from "@/structure/paths/isWritablePath.ts";
import type { PropertyPath } from "@/structure/paths/parsePropertyPath.ts";

const isStep = (path: PropertyPath | undefined, local: "first" | "rest") =>
  path?.type === "predicate" && path.predicate.equals(rdf(local));

/**
 * SHACL 1.0 has no list constraints: the members of an rdf:List are reached with a path that walks
 * it, `( ex:authors [ sh:zeroOrMorePath rdf:rest ] rdf:first )`. For such a path this is the part
 * that leads to the list itself (`ex:authors`) - the path a SHACL 1.2 sh:memberShape property on the
 * same list has. Undefined for any other path, and when that part is missing (a shape on the list
 * node itself) or has no single place to write a list to.
 */
export function listHeadPath(path: PropertyPath): PropertyPath | undefined {
  if (path.type !== "sequence" || path.items.length < 3) return undefined;
  const head = path.items.slice(0, -2);
  const [walk, member] = path.items.slice(-2);
  if (walk.type !== "zeroOrMore" || !isStep(walk.path, "rest") || !isStep(member, "first"))
    return undefined;
  const headPath: PropertyPath = head.length === 1 ? head[0] : { type: "sequence", items: head };
  return isWritablePath(headPath) ? headPath : undefined;
}
