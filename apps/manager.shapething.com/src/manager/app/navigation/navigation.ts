import type { NamedNode } from "@rdfjs/types";
import { select } from "@shapething/shacl-renderer";
import { useDataModel } from "../../data-model/dataModelContext.ts";
import type { DataModel } from "../../data-model/loadDataModel.ts";
import { isOwn, ownNamespace } from "../../data-model/editGraphs.ts";
import { compactIri, namespaceAlias } from "../../data-model/prefixes.ts";
import { factory, termKey, type Resource } from "../../data-model/rdf.ts";
import { cached, useCached } from "../../data-model/storeCache.ts";
import { buildTree, countNodes, type TreeNode } from "../../data-model/tree.ts";
import { classPropertyTree, propertyIndex } from "../../owl/propertyIndex.ts";
import { shapePropertyCount } from "../../shacl/propertyTree.ts";
import { vocabulariesOf } from "../../data-model/vocabularies.ts";
import { classSections } from "../../owl/useClassTree.ts";
import type { Origin } from "../paths.ts";
import classesQuery from "./queries/classes.rq";
import shapesQuery from "./queries/shapes.rq";

// The sidebar: one tree of classes with the shapes that target them, from the data model and its
// imports together, and below it what has no class to hang under.
export type Navigation = {
  classes: TreeNode[];
  shapesWithoutClass: TreeNode[];
  anonymousClasses: TreeNode[];
};

export type ClassRow = { class: Resource; parent?: Resource };
export type ShapeRow = {
  shape: Resource;
  class?: Resource;
  propertyCount: { value: string };
  queryCount: { value: string };
  ruleCount: { value: string };
};

export type Placement = Pick<TreeNode, "origin" | "source">;

// Managed when the data model's own graph says anything about it, even about an imported term: that
// is the part that can be edited. An override alone (sh:deactivated, a graph position) doesn't make
// it managed (isOwn).
// Otherwise the first import that declares it.
export function placementOf(dataModel: DataModel, term: Resource): Placement {
  const { store, importedGraphIRIs } = dataModel;
  if (isOwn(dataModel, term)) return { origin: "managed" };
  const source = importedGraphIRIs.find((graph) => store.countQuads(term, null, null, graph) > 0);
  return source ? { origin: "imported", source } : {};
}

const hasManaged = (node: TreeNode): boolean =>
  node.origin === "managed" || node.children.some(hasManaged);

// The classes nested by rdfs:subClassOf, across origins, each with the shapes targeting it first.
// Siblings with something of the data model's own in or below them go first. A shape targeting
// several classes shows under each. A class that is its own shape is one node (alsoShape), with the
// shape's count; any other class counts its OWL properties, when propertyCount is given. A shape
// counts what its Properties tab lists, when shapePropertyCount is given (as a class's row counts
// what its tab lists); otherwise its own properties, queries and rules.
export function buildClassTree(
  classRows: ClassRow[],
  shapeRows: ShapeRow[],
  place: (term: Resource) => Placement,
  propertyCount?: (cls: Resource) => number,
  shapePropertyCount?: (shape: Resource) => number,
): Pick<Navigation, "classes" | "shapesWithoutClass"> {
  const shapeNode = (row: ShapeRow): TreeNode => ({
    term: row.shape,
    kind: "shape",
    count:
      shapePropertyCount?.(row.shape) ??
      [row.propertyCount, row.queryCount, row.ruleCount].reduce(
        (sum, part) => sum + Number(part.value),
        0,
      ),
    children: [],
    ...place(row.shape),
  });

  const classKeys = new Set(classRows.map((row) => termKey(row.class)));
  const shapesByClass = new Map<string, ShapeRow[]>();
  const placed = new Set<string>();
  // A shape that is a class too targets itself (an implicit class target), sh:targetClass or not.
  for (const row of shapeRows) {
    const targets = [row.class, classKeys.has(termKey(row.shape)) ? row.shape : undefined];
    for (const target of targets) {
      if (!target || !classKeys.has(termKey(target))) continue;
      const shapes = shapesByClass.get(termKey(target)) ?? [];
      if (!shapes.some((known) => known.shape.equals(row.shape))) shapes.push(row);
      shapesByClass.set(termKey(target), shapes);
      placed.add(termKey(row.shape));
    }
  }
  // Shapes without a target class, and those whose target class has no place (a blank node).
  const withoutClass = new Map<string, ShapeRow>();
  for (const row of shapeRows) {
    const key = termKey(row.shape);
    if (!placed.has(key) && !withoutClass.has(key)) withoutClass.set(key, row);
  }

  const complete = (nodes: TreeNode[]): TreeNode[] => {
    const completed = nodes.map((node): TreeNode => {
      const shapes = shapesByClass.get(termKey(node.term)) ?? [];
      const self = shapes.find((row) => row.shape.equals(node.term));
      return {
        ...node,
        kind: "class" as const,
        ...place(node.term),
        count: self ? shapeNode(self).count : propertyCount?.(node.term),
        ...(self && { alsoShape: true }),
        children: [
          ...shapes.filter((row) => row !== self).map(shapeNode),
          ...complete(node.children),
        ],
      };
    });
    // Stable: within each group, the query's order stays.
    return [...completed.filter(hasManaged), ...completed.filter((node) => !hasManaged(node))];
  };

  return {
    classes: complete(buildTree(classRows, (row) => row.class)),
    shapesWithoutClass: [...withoutClass.values()].map(shapeNode),
  };
}

// Without the OWL side, a class is only the way to the shapes below it: those without any go, the
// rest stay as inert context.
function classesAsContext(nodes: TreeNode[]): TreeNode[] {
  return nodes.flatMap((node) => {
    if (node.kind !== "class" || node.alsoShape) {
      return [{ ...node, children: classesAsContext(node.children) }];
    }
    const children = classesAsContext(node.children);
    return children.length ? [{ ...node, children, context: true, inert: true }] : [];
  });
}

// The nodes that match, with the nodes above them as context; below a match only what matches too.
export function filterTree(nodes: TreeNode[], matches: (node: TreeNode) => boolean): TreeNode[] {
  return nodes.flatMap((node) => {
    const children = filterTree(node.children, matches);
    const match = matches(node);
    return match || children.length ? [{ ...node, children, context: !match }] : [];
  });
}

const origins: Origin[] = ["managed", "imported"];

// The same node from both origins once, the managed one kept.
const mergeOrigins = (lists: TreeNode[][]): TreeNode[] => {
  const seen = new Set<string>();
  return lists.flat().filter((node) => {
    const key = termKey(node.term);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

export function navigation(dataModel: DataModel): Promise<Navigation> {
  const { store } = dataModel;
  return cached(store, "navigation", async () => {
    const place = (term: Resource) => placementOf(dataModel, term);
    const vocabularies = vocabulariesOf(dataModel);

    const [classRows, shapeRows, index, anonymousByOrigin] = await Promise.all([
      select(classesQuery, store),
      vocabularies.shacl ? select(shapesQuery, store) : [],
      propertyIndex(dataModel),
      Promise.all(
        (vocabularies.owl ? origins : []).map(async (origin) =>
          (await classSections(dataModel, origin)).other.map((node) => ({
            ...node,
            kind: "class" as const,
            origin,
            source: place(node.term).source,
          })),
        ),
      ),
    ]);

    const { classes, shapesWithoutClass } = buildClassTree(
      classRows,
      shapeRows,
      place,
      vocabularies.owl ? (cls) => countNodes(classPropertyTree(index, cls)) : undefined,
      (shape) => shapePropertyCount(dataModel, shape),
    );
    return {
      classes: vocabularies.owl ? classes : classesAsContext(classes),
      shapesWithoutClass,
      anonymousClasses: mergeOrigins(anonymousByOrigin),
    };
  });
}

export function useNavigation(): Navigation {
  return useCached(navigation(useDataModel()));
}

const preferredPrefix = factory.namedNode("http://purl.org/vocab/vann/preferredNamespacePrefix");

// The data model's own short name: the vann:preferredNamespacePrefix it states about itself.
export function ownLabel({ store, dataModelIRI }: DataModel): string | undefined {
  const [quad] = store.getQuads(dataModelIRI, preferredPrefix, null, dataModelIRI);
  return quad?.object.value.trim() || undefined;
}

// A short name for an import: the prefix the data model uses for it, otherwise the last part of
// its IRI without an extension, such as "dcat-ap-nl-SHACL".
// Per prefix map, by graph IRI: asked for each row of the sidebar's trees.
const sourceLabels = new WeakMap<Record<string, string>, Map<string, string>>();

export function sourceLabel(graph: NamedNode, prefixes: Record<string, string>): string {
  let known = sourceLabels.get(prefixes);
  if (!known) sourceLabels.set(prefixes, (known = new Map()));
  let label = known.get(graph.value);
  if (label === undefined) known.set(graph.value, (label = computeSourceLabel(graph, prefixes)));
  return label;
}

function computeSourceLabel(graph: NamedNode, prefixes: Record<string, string>): string {
  const iri = graph.value;
  const alias = Object.entries(prefixes).find(
    ([, namespace]) => namespace === iri || namespace === `${iri}#` || namespace === `${iri}/`,
  )?.[0];
  if (alias) return alias;
  const last =
    iri
      .replace(/[#/]+$/, "")
      .split(/[#/]/)
      .pop() ?? iri;
  return last.replace(/\.(ttl|rdf|owl|jsonld|nt|nq|trig|n3|xml)$/i, "") || iri;
}

// The mark on a row in the tree, which is also its prefix chip in the sidebar: the prefix of its
// IRI; for a blank node, or an IRI in no prefix's namespace, the graph it comes from, by its
// prefix or else its file name (the data model's own by its preferred prefix). The empty prefix
// shows as the data model's preferred alias when it is the data model's own namespace. Undefined when there is nothing to go by: "Overig".
export type Mark = { key: string; label: string; title: string };

export function markOf(
  term: Resource,
  node: { origin?: Origin; source?: NamedNode },
  dataModel: DataModel,
): Mark | undefined {
  const { prefixes, dataModelIRI } = dataModel;
  const byAlias = (alias: string): Mark => ({
    key: alias,
    label: alias === "" ? (ownAliasOfEmpty(dataModel) ?? ":") : alias,
    title: prefixes[alias],
  });
  if (term.termType === "NamedNode") {
    const alias = namespaceAlias(term.value, prefixes);
    if (alias !== undefined) return byAlias(alias);
  }
  const graph = node.source ?? (node.origin === "managed" ? dataModelIRI : undefined);
  if (!graph) return undefined;
  const graphAlias = [`${graph.value}#`, `${graph.value}/`, graph.value]
    .map((namespace) => namespaceAlias(namespace, prefixes))
    .find((alias) => alias !== undefined);
  if (graphAlias !== undefined) return byAlias(graphAlias);
  const label =
    (graph.equals(dataModelIRI) ? ownLabel(dataModel) : undefined) ?? sourceLabel(graph, prefixes);
  return { key: `<${graph.value}>`, label, title: graph.value };
}

// An IRI as a prefixed name, its prefix as its prefix chip reads (markOf): by one of the data
// model's prefixes, or else, in the data model's own namespace, by the data model's own name.
// Undefined when neither fits.
export function prefixedName(iri: string, dataModel: DataModel): string | undefined {
  const compact = compactIri(iri, dataModel.prefixes);
  if (compact) {
    return compact.startsWith(":") ? `${ownAliasOfEmpty(dataModel) ?? ""}${compact}` : compact;
  }
  const namespace = ownNamespace(dataModel);
  const local = iri.startsWith(namespace) && iri.slice(namespace.length);
  if (!local || !/^[\w.-]+$/.test(local)) return undefined;
  return `${ownLabel(dataModel) ?? sourceLabel(dataModel.dataModelIRI, dataModel.prefixes)}:${local}`;
}

// The data model's preferred alias, when its empty prefix (":") is the data model's own namespace:
// its IRI, or whatever its own source declares ":" for, such as a thesaurus whose concepts live
// at its publisher's (http://vocabularies.unesco.org/thesaurus/ in a graph named otherwise).
function ownAliasOfEmpty(dataModel: DataModel): string | undefined {
  const own = ownLabel(dataModel);
  const iri = dataModel.dataModelIRI.value;
  const empty = dataModel.prefixes[""];
  return own &&
    empty !== undefined &&
    ([iri, `${iri}#`, `${iri}/`].includes(empty) || dataModel.ownPrefixes[""] === empty)
    ? own
    : undefined;
}
