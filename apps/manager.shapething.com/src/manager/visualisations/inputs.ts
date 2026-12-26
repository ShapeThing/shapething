import type { NamedNode, Term } from "@rdfjs/types";
import { sh } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import type { Resource } from "../data-model/rdf.ts";
import { listItems, st } from "../hierarchy/roles.ts";
import type { QueryColumn } from "./queryColumns.ts";
import { isColor, isDate, isDay, isGeo, isIcon, isImage, isNumber, isText } from "./values.ts";

// What a visualisation needs a column for, as the shape of its series says (visualisations.ttl).
export type Input = {
  shape: Resource;
  // The property the column is kept in, such as st:valueColumn.
  path: NamedNode;
  required: boolean;
  // The kinds of values it takes, the best one first.
  kinds: NamedNode[];
  // The property roles its values are likely of.
  roles: Term[];
  // The path of the input whose things it has the names of.
  names?: Term;
};

export function inputsOf(shapes: RdfStore, series: Resource): Input[] {
  const object = (subject: Resource, predicate: NamedNode) =>
    shapes.getQuads(subject, predicate)[0]?.object;
  const order = (shape: Resource) => Number(object(shape, sh("order"))?.value ?? 0);
  return shapes
    .getQuads(series, sh("property"))
    .map((quad) => quad.object as Resource)
    .filter((shape) => object(shape, st("columnKind")))
    .sort((a, b) => order(a) - order(b))
    .map((shape) => ({
      shape,
      path: object(shape, sh("path")) as NamedNode,
      required: Number(object(shape, sh("minCount"))?.value ?? 0) > 0,
      kinds: listItems(shapes, object(shape, st("columnKind"))!) as NamedNode[],
      roles: shapes.getQuads(shape, st("columnRole")).map((quad) => quad.object),
      names: object(shape, st("namesColumn")),
    }));
}

// Which values are of a kind.
const kindTests: Record<string, (term: Term) => boolean> = {
  [st("Text").value]: isText,
  [st("Number").value]: isNumber,
  [st("Date").value]: isDate,
  [st("Day").value]: isDay,
  [st("Geo").value]: isGeo,
  [st("Color").value]: isColor,
  [st("Icon").value]: isIcon,
  [st("Image").value]: isImage,
  [st("Thing").value]: (term) => term.termType === "NamedNode",
};

const isOf = (column: QueryColumn, kind: NamedNode): boolean =>
  column.values.some((value) => kindTests[kind.value]?.(value));

// Whether a column has values the input takes; one without any values may.
export const fits = (input: Input, column: QueryColumn): boolean =>
  column.values.length === 0 || input.kinds.some((kind) => isOf(column, kind));

// The columns that likely go with the inputs, by the path of the input. First by role: a column with the
// values of a property that has the role in the shapes of the dataset. Then, for what is still needed, the
// first column with the best kind of values. An input is only given a column no other one has. `kept`: the
// ones that are known already, by the same path.
export function guessColumns(
  inputs: Input[],
  columns: QueryColumn[],
  kept: Map<string, string> = new Map(),
): Map<string, string> {
  const guessed = new Map<string, string>();
  const used = new Set<string>();
  const give = (input: Input, column: QueryColumn | undefined) => {
    if (!column || guessed.has(input.path.value)) return;
    guessed.set(input.path.value, column.name);
    used.add(column.name);
    // Its names go with it, so nothing else takes those.
    for (const other of inputs) {
      if (!other.names?.equals(input.path)) continue;
      give(
        other,
        free().find((each) => each.names === column.name && fits(other, each)),
      );
    }
  };
  const free = () => columns.filter(({ name }) => !used.has(name));
  const left = () => inputs.filter(({ path, names }) => !names && !guessed.has(path.value));

  for (const name of kept.values()) used.add(name);
  // Those with names of their own last: they give what is not kept of those.
  for (const input of [...inputs].sort((a, b) => Number(!a.names) - Number(!b.names))) {
    give(
      input,
      columns.find(({ name }) => name === kept.get(input.path.value)),
    );
  }
  for (const input of left()) {
    give(
      input,
      free().find(
        (column) =>
          fits(input, column) &&
          input.roles.some((role) => column.roles.some((each) => each === role.value)),
      ),
    );
  }
  for (const input of left()) {
    // An input with a role that can do without is left empty rather than given a date of anything.
    if (!input.required && input.roles.length > 0) continue;
    for (const kind of input.kinds) {
      if (guessed.has(input.path.value)) break;
      give(
        input,
        free().find((column) => isOf(column, kind)),
      );
    }
  }
  return guessed;
}
