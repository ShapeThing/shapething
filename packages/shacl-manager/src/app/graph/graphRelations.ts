import type { NamedNode } from "@rdfjs/types";
import { select } from "@shapething/shacl-renderer";
import type { DataModel } from "../../data-model/loadDataModel.ts";
import { termKey, type Resource } from "../../data-model/rdf.ts";
import { cached } from "../../data-model/storeCache.ts";
import graphRelationsQuery from "./queries/graphRelations.rq";

// A property of a class (by its rdfs:domain) or of a shape (by its sh:property), with what its
// values are: a class or shape (target), a datatype, or neither when nothing says.
export type Relation = {
  subject: Resource;
  property: NamedNode;
  target?: Resource;
  datatype?: NamedNode;
};

const XSD = "http://www.w3.org/2001/XMLSchema#";
const literalTypes = new Set([
  "http://www.w3.org/2000/01/rdf-schema#Literal",
  "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString",
  "http://www.w3.org/1999/02/22-rdf-syntax-ns#HTML",
  "http://www.w3.org/1999/02/22-rdf-syntax-ns#XMLLiteral",
  "http://www.w3.org/1999/02/22-rdf-syntax-ns#JSON",
  "http://schema.org/Text",
  "https://schema.org/Text",
  "http://schema.org/Boolean",
  "https://schema.org/Boolean",
  "http://schema.org/Number",
  "https://schema.org/Number",
  "http://schema.org/Integer",
  "https://schema.org/Integer",
  "http://schema.org/Float",
  "https://schema.org/Float",
  "http://schema.org/Date",
  "https://schema.org/Date",
  "http://schema.org/DateTime",
  "https://schema.org/DateTime",
  "http://schema.org/Time",
  "https://schema.org/Time",
  "http://schema.org/URL",
  "https://schema.org/URL",
]);

// Whether a range is a kind of literal, not a class of resources.
export const isLiteralType = (term: Resource): term is NamedNode =>
  term.termType === "NamedNode" && (term.value.startsWith(XSD) || literalTypes.has(term.value));

type Row = {
  property: NamedNode;
  domain?: Resource;
  includedDomain?: Resource;
  range?: Resource;
  includedRange?: Resource;
  shape?: Resource;
  target?: Resource;
  datatype?: NamedNode;
};

// Joins the query's rows: each property's domains with its ranges (schema.org's *Includes only
// where rdfs says nothing), and each shape's property shapes as they are.
export function relationsFromRows(rows: Row[]): Relation[] {
  type Sides = Record<"domain" | "includedDomain" | "range" | "includedRange", Resource[]>;
  const byProperty = new Map<string, { property: NamedNode } & Sides>();
  const relations: Relation[] = [];
  for (const row of rows) {
    if (row.shape) {
      relations.push({
        subject: row.shape,
        property: row.property,
        ...(row.target && { target: row.target }),
        ...(row.datatype && { datatype: row.datatype }),
      });
      continue;
    }
    const key = termKey(row.property);
    let sides = byProperty.get(key);
    if (!sides) {
      sides = {
        property: row.property,
        domain: [],
        includedDomain: [],
        range: [],
        includedRange: [],
      };
      byProperty.set(key, sides);
    }
    for (const side of ["domain", "includedDomain", "range", "includedRange"] as const) {
      const value = row[side];
      if (value && !sides[side].some((known) => known.equals(value))) sides[side].push(value);
    }
  }
  for (const { property, domain, includedDomain, range, includedRange } of byProperty.values()) {
    const domains = domain.length ? domain : includedDomain;
    const ranges = range.length ? range : includedRange;
    for (const subject of domains) {
      if (!ranges.length) relations.push({ subject, property });
      for (const value of ranges) {
        relations.push(
          isLiteralType(value)
            ? { subject, property, datatype: value }
            : { subject, property, target: value },
        );
      }
    }
  }
  return relations;
}

export const graphRelations = (dataModel: DataModel): Promise<Relation[]> =>
  cached(dataModel.store, "graphRelations", async () =>
    relationsFromRows(
      (await select(graphRelationsQuery, dataModel.store, {
        dataModel: dataModel.dataModelIRI,
      })) as Row[],
    ),
  );
