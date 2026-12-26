import type { Literal, Term } from "@rdfjs/types";
import type { Feature, FeatureCollection, GeoJsonProperties, Geometry } from "geojson";
import { literalToGeometry } from "@/helpers/geometryLiteral.ts";
import { resourceRoles } from "@/collection/resourceDescription.ts";
import { iconifyDatatype, st } from "@/helpers/namespaces.ts";
import {
  firstColor,
  iconRolePropertyPaths,
  propertyPathsByRole,
  valueNodeClassifications,
  valueNodeColor,
  valueNodeDepiction,
  valueNodeDescription,
  valueNodeIcon,
  valueNodeLabel,
  valueNodeShapes,
} from "@/resolution/label.ts";
import { walkPropertyPath } from "@/structure/paths/walkPropertyPath.ts";
import type { PropertyUIElement } from "@/structure/PropertyUIElement.ts";
import type { BCP47 } from "@/types/BCP47.ts";

// One hop into `row`'s own properties, for the common case where a property's value is a Feature/
// geometry IRI or blank node rather than the geo literal itself. Which property that is gets
// declared explicitly by the shape author via `shui:propertyRole st:GeoRole` on a property shape
// under `row`'s own sh:node (or sh:class-targeted) shape - a ShapeThing-original addition to the
// spec's own Property Roles mechanism (resolution/label.ts's labelRolePropertyPaths/
// depictionRolePropertyPaths are the shui:LabelRole/DepictionRole siblings this mirrors), rather
// than guessing from well-known predicate names.
function geoRoleGeometry(shape: PropertyUIElement, row: Term): Feature | Geometry | undefined {
  const value = propertyPathsByRole(shape, st("GeoRole"))
    .flatMap((path) => walkPropertyPath(path, row, shape.dataGraph))
    .find((candidate): candidate is Literal => candidate.termType === "Literal");
  return value && literalToGeometry(value);
}

/** How a value shows on the map, as the properties of its feature (see valueToFeature). */
export type PlaceProperties = {
  title?: string;
  classification?: string;
  description?: string;
  // Any CSS color.
  color?: string;
  // The name of an Iconify icon, or else the URL of an image of one.
  iconName?: string;
  icon?: string;
  // The URL of a picture.
  depiction?: string;
  // Where its title links to.
  href?: string;
};

// The icon of `row`: a shui:IconRole value typed as an Iconify icon name (as st:IconifyEditor writes),
// or the image valueNodeIcon finds for every other viewer.
function placeIcon(
  shape: PropertyUIElement,
  row: Term,
): Pick<PlaceProperties, "iconName" | "icon"> {
  const iconName = iconRolePropertyPaths(shape)
    .flatMap((path) => walkPropertyPath(path, row, shape.dataGraph))
    .find((value) => value.termType === "Literal" && value.datatype.equals(iconifyDatatype))?.value;
  return iconName
    ? { iconName }
    : { icon: valueNodeIcon({ term: row, propertyShape: shape })?.value };
}

// The color of `row`: by the st:ColorRole of the property's own value shapes, as its other roles, or of
// the shapes of its class; else that of its first classification with one, as in the calendar.
function placeColor(
  shape: PropertyUIElement,
  row: Term,
  classifications: Term[],
): string | undefined {
  const { dataGraph } = shape;
  const own = propertyPathsByRole(shape, st("ColorRole")).flatMap((path) =>
    walkPropertyPath(path, row, dataGraph),
  );
  return (
    firstColor(own, dataGraph) ??
    [row, ...classifications]
      .map((term) => valueNodeColor({ term, propertyShape: shape }))
      .find((color) => color !== undefined)
  );
}

// Where `row` links to: the st:href of its label property, or else itself, as in the calendar.
function placeHref(shape: PropertyUIElement, row: Term): string | undefined {
  const { hrefs } = resourceRoles(valueNodeShapes(shape), shape.shapesGraph);
  const href = hrefs
    .flatMap((path) => walkPropertyPath(path, row, shape.dataGraph))
    .find((value) => value.termType !== "BlankNode");
  return href?.value ?? (row.termType === "NamedNode" ? row.value : undefined);
}

// How `row` shows, via the same roles ValueTableViewer's cells and LabelViewer already resolve through
// (see resolution/label.ts) - null for a literal row, since the property's value IS the geometry then,
// with no separate node to hang a title or a color off of.
function placeProperties(
  shape: PropertyUIElement,
  row: Term,
  languages: BCP47[],
): GeoJsonProperties {
  if (row.termType !== "NamedNode" && row.termType !== "BlankNode") return null;
  const options = { term: row, propertyShape: shape, languages };
  const classifications = valueNodeClassifications(options);
  const properties: PlaceProperties = {
    title: valueNodeLabel(options).value,
    classification: classifications.map(({ label }) => label).join(", ") || undefined,
    description: valueNodeDescription(options),
    color: placeColor(
      shape,
      row,
      classifications.map(({ term }) => term),
    ),
    ...placeIcon(shape, row),
    depiction: valueNodeDepiction(options)?.value,
    href: placeHref(shape, row),
  };
  return properties;
}

function toFeature(geometry: Feature | Geometry, properties: GeoJsonProperties): Feature {
  return geometry.type === "Feature"
    ? { ...geometry, properties: { ...geometry.properties, ...properties } }
    : { type: "Feature", geometry, properties };
}

/**
 * Resolves one of this property's values into a GeoJSON Feature, trying every representation this
 * viewer understands in turn: a WKT or GeoJSON literal directly on the value, or - when the value
 * is an IRI/blank node instead - one hop into its own properties via st:GeoRole (see
 * geoRoleGeometry). Returns undefined when neither applies. The feature's own properties say how
 * widget.tsx shows it (PlaceProperties).
 */
export function valueToFeature(
  shape: PropertyUIElement,
  row: Term,
  languages: BCP47[],
): Feature | undefined {
  const geometry = literalToGeometry(row) ?? geoRoleGeometry(shape, row);
  return geometry && toFeature(geometry, placeProperties(shape, row, languages));
}

function extendBounds(bounds: [number, number, number, number], position: number[]): void {
  bounds[0] = Math.min(bounds[0], position[0]);
  bounds[1] = Math.min(bounds[1], position[1]);
  bounds[2] = Math.max(bounds[2], position[0]);
  bounds[3] = Math.max(bounds[3], position[1]);
}

// Coordinates nest to varying depths depending on geometry type (a Point's is a single position, a
// MultiPolygon's is positions nested three deep) - so rather than a bbox-per-type helper, walk
// arbitrarily deep and treat the first array-of-numbers found as a position.
function walkCoordinates(value: unknown, bounds: [number, number, number, number]): void {
  if (!Array.isArray(value)) return;
  if (typeof value[0] === "number") {
    extendBounds(bounds, value as number[]);
    return;
  }
  for (const item of value) walkCoordinates(item, bounds);
}

// GeometryCollection has no `coordinates` of its own - recurse into its members instead. Kept
// separate from walkCoordinates() so that function can stay about array shape, not GeoJSON shape.
function walkGeometry(geometry: Geometry, bounds: [number, number, number, number]): void {
  if (geometry.type === "GeometryCollection") {
    for (const inner of geometry.geometries) walkGeometry(inner, bounds);
  } else {
    walkCoordinates(geometry.coordinates, bounds);
  }
}

/**
 * The bounding box `[minLng, minLat, maxLng, maxLat]` covering every feature's coordinates, for
 * fitBounds() - undefined when the collection has no features (nothing to fit to). A small local
 * substitute for @turf/turf's bbox(), which this widget doesn't otherwise need.
 */
export function featureCollectionBounds(
  collection: FeatureCollection,
): [number, number, number, number] | undefined {
  const bounds: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const feature of collection.features) walkGeometry(feature.geometry, bounds);
  return Number.isFinite(bounds[0]) ? bounds : undefined;
}
