import type { Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { termKey } from "@/helpers/termKey.ts";
import type { ChoiceElement } from "@/structure/ChoiceElement.ts";
import type { GroupUIElement } from "@/structure/GroupUIElement.ts";
import { walkPropertyPath } from "@/structure/paths/walkPropertyPath.ts";
import type { PropertyUIElement } from "@/structure/PropertyUIElement.ts";
import { reaches } from "@/structure/reaches.ts";

/** The values of `property` that Environment.highlightGraph marks: those its path reaches there. */
export function highlightedValues(property: PropertyUIElement, highlightGraph: RdfStore): Term[] {
  const path = property.propertyPath();
  return path ? walkPropertyPath(path, property.focusNode, highlightGraph) : [];
}

/**
 * Whether `element` holds a value that Environment.highlightGraph marks: a property's own, one in
 * what is nested in its values, or that of anything in a group or choice.
 */
export function hasHighlight(
  element: PropertyUIElement | ChoiceElement | GroupUIElement,
  highlightGraph: RdfStore,
): boolean {
  if (element.kind === "group") {
    return element.children.some((child) => hasHighlight(child, highlightGraph));
  }
  if (element.kind === "choice") {
    return element
      .children()
      .flat()
      .some((child) => hasHighlight(child, highlightGraph));
  }
  const values = element.getObjects();
  const marked = highlightedValues(element, highlightGraph);
  if (values.some((value) => marked.some((term) => term.equals(value)))) return true;
  const nested = new Set(
    highlightGraph
      .getQuads()
      .filter(({ subject }) => !subject.equals(element.focusNode))
      .map(({ subject }) => termKey(subject)),
  );
  return nested.size > 0 && reaches(element.dataGraph, values, nested, element.focusNode);
}
