import type { Quad, Term } from "@rdfjs/types";
import { Parser } from "n3";
import { RdfStore } from "rdf-stores";
import { factory, type Resource } from "../data-model/rdf.ts";
import { st } from "../hierarchy/roles.ts";
import { SUBJECT } from "./constructTable.ts";
import turtle from "./mapPlaces.ttl?raw";
import type { QueryResult } from "./runQuery.ts";
import { checkedColumns, isProblem, type Columns, type Problem } from "./series.ts";
import type { TextOf } from "./termText.ts";
import { iconify, isColorNode, isGeo, isIcon, isImage } from "./values.ts";

export const map = st("Map");

export type MapColumns = {
  geoColumn: string;
  labelColumn: string;
  typeColumn?: string;
  descriptionColumn?: string;
  colorColumn?: string;
  iconColumn?: string;
  depictionColumn?: string;
  thingColumn?: string;
};

// The columns of the result a map draws, or what is wrong with them.
export function mapColumns(result: QueryResult, columns: Columns): MapColumns | Problem {
  const checked = checkedColumns(result, columns, ["geoColumn", "labelColumn"]);
  if (isProblem(checked)) return checked;
  if (!result.rows.some((row) => isGeo(row[checked.geoColumn]))) return { problem: "map-no-geo" };
  return checked;
}

const node = (name: string) => factory.namedNode(`urn:manager:map:${name}`);
// The second one when the places have a type, by which they are clustered.
export const mapShape = node("shape");
export const clusteredMapShape = node("clusteredShape");
export const mapNode = node("map");
export const mapShapes = RdfStore.createDefault();
for (const quad of new Parser().parse(turtle)) mapShapes.addQuad(quad);

const colorParts = [st("hue"), st("saturation"), st("lightness")];

// The colours that are nodes, as st:ColorEditor writes them: a query finds the node, and what the colour
// is is in the dataset, or in what a CONSTRUCT query makes.
export async function readColors(result: QueryResult, column: string): Promise<RdfStore> {
  const nodes = result.rows.flatMap((row) => row[column] ?? []).filter(isColorNode);
  const colors = RdfStore.createDefault();
  if (nodes.length === 0) return colors;
  const dataset = await result.describe([]);
  for (const color of nodes) {
    for (const part of colorParts) {
      for (const { object } of dataset.getQuads(color as Resource, part)) {
        colors.addQuad(factory.quad(color as Resource, part, object));
      }
    }
  }
  const made = result.rowsOf?.(colorParts.map(({ value }) => value));
  for (const row of Array.isArray(made) ? made : []) {
    for (const part of colorParts) {
      const value = row[part.value];
      if (!value || !row[SUBJECT]) continue;
      colors.addQuad(
        factory.quad(row[SUBJECT] as Resource, part, value as Quad["object"] as Resource),
      );
    }
  }
  return colors;
}

export type MapData = {
  places: RdfStore;
  things: Term[];
  // How many rows have a place in coordinates the map does not know, and how many a colour that is not
  // in `colors`.
  otherCoordinates: number;
  unreadColors: number;
};

// GeoSPARQL can have the coordinate system in front of the WKT. Without one, or with this one, they are
// longitude and latitude, as the map has them.
const COORDINATES = /^\s*<([^>]*)>\s*/;
const CRS84 = /\/OGC\/[\d.]+\/CRS84$/;

// A place for each row with one: a row of its own, as one thing can be at more than one.
export function mapData(
  { rows }: Pick<QueryResult, "rows">,
  columns: MapColumns,
  textOf: TextOf,
  colors: RdfStore,
): MapData {
  const places = RdfStore.createDefault();
  const things: Term[] = [];
  let otherCoordinates = 0;
  let unreadColors = 0;
  rows.forEach((row, index) => {
    const value = (column: string | undefined) => (column ? row[column] : undefined);
    const geo = value(columns.geoColumn);
    if (geo?.termType !== "Literal" || !isGeo(geo)) return;
    const system = COORDINATES.exec(geo.value);
    if (system && !CRS84.test(system[1]!)) {
      otherCoordinates++;
      return;
    }
    const place = node(`place-${index}`);
    const add = (name: string, object: Term) =>
      places.addQuad(factory.quad(place, node(name), object as Resource));
    places.addQuad(factory.quad(mapNode, node("place"), place));
    add("geo", factory.literal(geo.value.replace(COORDINATES, ""), geo.datatype));

    const label = value(columns.labelColumn);
    add("label", factory.literal(label ? textOf(label) : "–"));
    const type = value(columns.typeColumn);
    if (type) add("type", factory.literal(textOf(type)));
    const description = value(columns.descriptionColumn);
    if (description) add("description", factory.literal(textOf(description)));
    // A label that is a thing itself links to that.
    const thing = columns.thingColumn ? value(columns.thingColumn) : label;
    if (thing?.termType === "NamedNode") {
      add("about", thing);
      things.push(thing);
    }

    const color = value(columns.colorColumn);
    if (color && isColorNode(color)) {
      const parts = colors.getQuads(color as Resource);
      if (parts.length === 0) unreadColors++;
      else add("color", color);
      for (const part of parts) places.addQuad(part);
    } else if (color) add("color", factory.literal(color.value));

    const icon = value(columns.iconColumn);
    if (icon && isIcon(icon)) add("icon", factory.literal(icon.value, iconify));
    else if (icon && isImage(icon)) add("icon", factory.namedNode(icon.value));
    const depiction = value(columns.depictionColumn);
    if (depiction && isImage(depiction)) add("depiction", factory.namedNode(depiction.value));
  });
  return { places, things, otherCoordinates, unreadColors };
}
