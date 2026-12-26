import type { Term } from "@rdfjs/types";
import { rdf, xsd } from "@shapething/shacl-renderer";
import { Parser } from "n3";
import { RdfStore } from "rdf-stores";
import { factory, type Resource } from "../data-model/rdf.ts";
import { st } from "../hierarchy/roles.ts";
import turtle from "./galleryCards.ttl?raw";
import type { QueryResult } from "./runQuery.ts";
import { checkedColumns, type Columns, type Problem } from "./series.ts";
import type { TextOf } from "./termText.ts";
import { isImage } from "./values.ts";

export const gallery = st("Gallery");

export type GalleryColumns = {
  labelColumn: string;
  depictionColumn?: string;
  typeColumn?: string;
  descriptionColumn?: string;
  thingColumn?: string;
};

// The columns of the result a gallery draws, or what is wrong with them.
export const galleryColumns = (result: QueryResult, columns: Columns): GalleryColumns | Problem =>
  checkedColumns(result, columns, ["labelColumn"]);

const node = (name: string) => factory.namedNode(`urn:manager:gallery:${name}`);
export const galleryShape = node("shape");
export const galleryShapes = RdfStore.createDefault();
for (const quad of new Parser().parse(turtle)) galleryShapes.addQuad(quad);

export type GalleryData = { cards: RdfStore; things: Term[] };

// A card for each of the first `count` rows: a row of its own, as in a table.
export function galleryData(
  { rows }: Pick<QueryResult, "rows">,
  columns: GalleryColumns,
  textOf: TextOf,
  count: number,
): GalleryData {
  const cards = RdfStore.createDefault();
  const things: Term[] = [];
  rows.slice(0, count).forEach((row, index) => {
    const value = (column: string | undefined) => (column ? row[column] : undefined);
    const card = node(`card-${index}`);
    const add = (name: string, object: Term) =>
      cards.addQuad(factory.quad(card, node(name), object as Resource));
    cards.addQuad(factory.quad(card, rdf("type"), node("Card")));
    add("index", factory.literal(String(index), xsd("integer")));

    const label = value(columns.labelColumn);
    add("label", factory.literal(label ? textOf(label) : "–"));
    const depiction = value(columns.depictionColumn);
    if (depiction && isImage(depiction)) add("depiction", factory.namedNode(depiction.value));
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
  });
  return { cards, things };
}
