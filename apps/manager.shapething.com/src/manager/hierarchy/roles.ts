import type { NamedNode, Term } from "@rdfjs/types";
import { rdf, sh, shui } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { factory, termKey, type Resource } from "../data-model/rdf.ts";
import { withSubClasses } from "./subClasses.ts";

export const st = (name: string) => factory.namedNode(`http://shapething.com/${name}`);

// A hierarchy the shapes graph describes by the roles of a node shape's property shapes:
// st:ParentRole and st:ChildRole say where an instance of its target classes sits, st:RootRole
// what it is a top of, shui:LabelRole what it is called, shui:ClassificationRole what it belongs to
// (shown as a chip beside its label). Each as a SPARQL property path, the paths of one role joined
// as alternatives. Without a parent or child role there is nothing above or below: the shape's
// target classes are one flat list, and `up` and `root` are left out. st:FacetRole marks the
// property shapes the filters above the tree are made of.
export type Hierarchy = {
  shape: Resource;
  facets: Resource[];
  // The target classes, as the shapes name them.
  classes: NamedNode[];
  // Those and the classes below them in the shapes graph: an instance may be typed with its most
  // specific class only. The data graph can name more (see withSubClasses).
  memberClasses: NamedNode[];
  // From a node to the one above it: the parent paths, and the child paths read backwards. Absent
  // without a parent or child role, when every member is on one level (queries.ts).
  up?: string;
  // The classes only some of its members are of that can be a parent (the sh:class of the parent
  // role), such as folders among queries: those come first on a level. Absent when all can.
  parentClasses?: NamedNode[];
  root?: string;
  label?: string;
  classification?: string;
  // The shui:LabelRole path of a classification value's own shape (a scheme's own dct:title), for
  // labelling the chip: the sh:node of the classification property, else the shape that targets the
  // class the value belongs to - not `label`, which titles the hierarchy's
  // rows (a concept's skos:prefLabel).
  classificationLabel?: string;
};

const iri = (term: Term) => `<${term.value.replace(/[<>"{}|^`\\\s]/g, encodeURIComponent)}>`;

export function listItems(store: RdfStore, list: Term): Term[] {
  const items: Term[] = [];
  for (let node = list; !node.equals(rdf("nil"));) {
    const first = store.getQuads(node, rdf("first"), null, null)[0];
    const rest = store.getQuads(node, rdf("rest"), null, null)[0];
    if (!first || !rest) break;
    items.push(first.object);
    node = rest.object;
  }
  return items;
}

// A SHACL property path as a SPARQL one.
export function sparqlPath(store: RdfStore, path: Term): string | undefined {
  if (path.termType === "NamedNode") return iri(path);
  if (path.termType !== "BlankNode") return undefined;
  const object = (predicate: NamedNode) => store.getQuads(path, predicate, null, null)[0]?.object;
  const group = (parts: (string | undefined)[], separator: string) =>
    parts.every((part) => part !== undefined) && parts.length > 0
      ? `(${parts.join(separator)})`
      : undefined;
  const inverse = object(sh("inversePath"));
  if (inverse) return wrap("^", sparqlPath(store, inverse));
  const alternative = object(sh("alternativePath"));
  if (alternative) {
    return group(
      listItems(store, alternative).map((item) => sparqlPath(store, item)),
      "|",
    );
  }
  for (const [predicate, modifier] of [
    ["zeroOrMorePath", "*"],
    ["oneOrMorePath", "+"],
    ["zeroOrOnePath", "?"],
  ] as const) {
    const inner = object(sh(predicate));
    if (inner) return wrap("", sparqlPath(store, inner), modifier);
  }
  const first = object(rdf("first"));
  if (first)
    return group(
      listItems(store, path).map((item) => sparqlPath(store, item)),
      "/",
    );
  return undefined;
}

const wrap = (before: string, inner: string | undefined, after = "") =>
  inner === undefined ? undefined : `${before}(${inner})${after}`;

const alternatives = (paths: string[]) => (paths.length ? paths.join("|") : undefined);

// The hierarchies of the shapes graph: one per node shape with a target class and a parent or
// child role. A shapes graph without any such role still describes its data: its target-class
// shapes become one flat list instead, with every member on the same level.
export function hierarchiesOf(store: RdfStore): Hierarchy[] {
  const byShape = new Map<
    string,
    {
      shape: Resource;
      roles: Map<string, string[]>;
      facets: Resource[];
      // The sh:class of the classification role's property shapes: the classes a chip's value is of.
      valueClasses: Resource[];
      // Their sh:node: the shapes that say what a chip's value is called.
      valueShapes: Resource[];
      parentClasses: NamedNode[];
    }
  >();
  const shapeEntry = (shape: Resource) => {
    const key = termKey(shape);
    let entry = byShape.get(key);
    if (!entry)
      byShape.set(
        key,
        (entry = {
          shape,
          roles: new Map(),
          facets: [],
          valueClasses: [],
          valueShapes: [],
          parentClasses: [],
        }),
      );
    return entry;
  };
  for (const { subject: property, object: role } of store.getQuads(
    null,
    shui("propertyRole"),
    null,
    null,
  )) {
    if (property.termType !== "NamedNode" && property.termType !== "BlankNode") continue;
    const path = store.getQuads(property, sh("path"), null, null)[0]?.object;
    const sparql = path && sparqlPath(store, path);
    if (!sparql) continue;
    const valueClass = store.getQuads(property, sh("class"), null, null)[0]?.object;
    for (const { subject: shape } of store.getQuads(null, sh("property"), property, null)) {
      if (shape.termType !== "NamedNode" && shape.termType !== "BlankNode") continue;
      const entry = shapeEntry(shape);
      if (role.equals(st("FacetRole"))) entry.facets.push(property);
      if (role.equals(st("ParentRole")) && valueClass?.termType === "NamedNode")
        entry.parentClasses.push(valueClass);
      if (
        role.equals(shui("ClassificationRole")) &&
        (valueClass?.termType === "NamedNode" || valueClass?.termType === "BlankNode")
      )
        entry.valueClasses.push(valueClass);
      if (role.equals(shui("ClassificationRole"))) {
        for (const { object: node } of store.getQuads(property, sh("node"), null, null)) {
          if (node.termType === "NamedNode" || node.termType === "BlankNode")
            entry.valueShapes.push(node);
        }
      }
      const paths = entry.roles.get(role.value) ?? [];
      paths.push(sparql);
      entry.roles.set(role.value, paths);
    }
  }

  // Every node shape with a target class has a list of its instances, role or not: one to show
  // flat when the shapes graph names no parent or child.
  for (const { subject: shape } of store.getQuads(null, sh("targetClass"), null, null)) {
    if (shape.termType !== "NamedNode" && shape.termType !== "BlankNode") continue;
    shapeEntry(shape);
  }

  // The shui:LabelRole paths by the class a shape targets: how a classification value is labelled
  // by its own shape, such as a concept scheme's dct:title.
  const labelRoles = new Map<string, string[]>();
  for (const { shape, roles } of byShape.values()) {
    const labelPaths = roles.get(shui("LabelRole").value);
    if (!labelPaths?.length) continue;
    for (const { object: cls } of store.getQuads(shape, sh("targetClass"), null, null)) {
      labelRoles.set(cls.value, [...(labelRoles.get(cls.value) ?? []), ...labelPaths]);
    }
  }
  const labelForClasses = (classes: Resource[]) =>
    alternatives([...new Set(classes.flatMap((cls) => labelRoles.get(cls.value) ?? []))]);
  const labelForShapes = (shapes: Resource[]) =>
    alternatives([
      ...new Set(
        shapes.flatMap(
          (shape) => byShape.get(termKey(shape))?.roles.get(shui("LabelRole").value) ?? [],
        ),
      ),
    ]);

  const hierarchies: Hierarchy[] = [];
  for (const entry of byShape.values()) {
    const { shape, roles, facets, valueClasses, valueShapes } = entry;
    const paths = (role: NamedNode) => roles.get(role.value) ?? [];
    const classes = store
      .getQuads(shape, sh("targetClass"), null, null)
      .flatMap(({ object }) => (object.termType === "NamedNode" ? [object] : []));
    if (classes.length === 0) continue;
    const up = alternatives([
      ...paths(st("ParentRole")),
      ...paths(st("ChildRole")).map((path) => `^(${path})`),
    ]);
    const parentClasses = entry.parentClasses.filter((parent) =>
      classes.some((cls) => cls.equals(parent)),
    );
    hierarchies.push({
      shape,
      facets,
      classes,
      memberClasses: withSubClasses(classes, store),
      ...(up !== undefined && { up }),
      ...(parentClasses.length > 0 && parentClasses.length < classes.length && { parentClasses }),
      root: alternatives(paths(st("RootRole"))),
      label: alternatives(paths(shui("LabelRole"))),
      classification: alternatives(paths(shui("ClassificationRole"))),
      classificationLabel: labelForShapes(valueShapes) ?? labelForClasses(valueClasses),
    });
  }
  // A parent or child role names a hierarchy: show those, as before. Without any, the shapes'
  // target classes are still the data this graph describes, shown as one flat list.
  // With the filters of the other shapes of their classes, such as a deactivated shape that holds
  // only filters and so adds no field to a form.
  const nested = hierarchies
    .filter((hierarchy) => hierarchy.up !== undefined)
    .map((hierarchy) => ({ ...hierarchy, facets: facetsOfClasses(hierarchy, hierarchies) }));
  return nested.length > 0 ? nested : hierarchies.length > 0 ? [flattened(hierarchies)] : [];
}

// The hierarchy's own filters, then those of the other shapes that target one of its classes.
function facetsOfClasses(hierarchy: Hierarchy, all: Hierarchy[]): Resource[] {
  const classes = new Set(hierarchy.classes.map((cls) => cls.value));
  const others = all.filter(
    (other) => other !== hierarchy && other.classes.some((cls) => classes.has(cls.value)),
  );
  const facets = [hierarchy, ...others].flatMap((each) => each.facets);
  return [...new Map(facets.map((facet) => [termKey(facet), facet])).values()];
}

// One flat list from the target-class shapes of a shapes graph that names no parent or child: their
// classes and roles together, so everything the shapes describe shows in one list.
function flattened(hierarchies: Hierarchy[]): Hierarchy {
  const distinct = <T>(items: T[], key: (item: T) => string) => [
    ...new Map(items.map((item) => [key(item), item])).values(),
  ];
  const combined = (pick: (hierarchy: Hierarchy) => string | undefined) =>
    alternatives(
      distinct(
        hierarchies.flatMap((hierarchy) => {
          const path = pick(hierarchy);
          return path === undefined ? [] : [path];
        }),
        (path) => path,
      ),
    );
  return {
    shape: hierarchies[0]!.shape,
    facets: distinct(
      hierarchies.flatMap((hierarchy) => hierarchy.facets),
      termKey,
    ),
    classes: distinct(
      hierarchies.flatMap((hierarchy) => hierarchy.classes),
      (cls) => cls.value,
    ),
    memberClasses: distinct(
      hierarchies.flatMap((hierarchy) => hierarchy.memberClasses),
      (cls) => cls.value,
    ),
    label: combined((hierarchy) => hierarchy.label),
    classification: combined((hierarchy) => hierarchy.classification),
    classificationLabel: combined((hierarchy) => hierarchy.classificationLabel),
  };
}

export { iri as sparqlTerm };
