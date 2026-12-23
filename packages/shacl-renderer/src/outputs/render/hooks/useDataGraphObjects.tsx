import type { Term } from "@rdfjs/types";
import type { PropertyUIElement } from "@/structure/PropertyUIElement.ts";
import { useReactiveRead } from "@/outputs/render/hooks/useReactiveRead.tsx";

function cacheKey(property: PropertyUIElement): string {
  return `${property.propertyShapes.map((shape) => shape.value).join("|")}@${property.focusNode.value}`;
}

/**
 * This property's current values (see PropertyUIElement.getObjects), kept live - see
 * useReactiveRead()/helpers/reactiveRdfStore.ts.
 */
export function useDataGraphObjects(property: PropertyUIElement): Term[] {
  return useReactiveRead(property.dataGraph, cacheKey(property), () => property.getObjects());
}

/**
 * The values a table cell shows: those view mode shows, except for a SHACL 1.0 list path, whose
 * members are listed as plain values (see PropertyUIElement.valueNodes) - a cell renders no list.
 */
export function useCellObjects(property: PropertyUIElement): Term[] {
  return useReactiveRead(property.dataGraph, `cell@${cacheKey(property)}`, () =>
    property.isListPath() ? property.valueNodes() : property.viewObjects(),
  );
}

/**
 * The values view mode shows of this property (see PropertyUIElement.viewObjects: the first
 * alternative with a value, for a property of at most one value), kept live.
 */
export function useViewObjects(property: PropertyUIElement): Term[] {
  return useReactiveRead(property.dataGraph, `view@${cacheKey(property)}`, () =>
    property.viewObjects(),
  );
}
