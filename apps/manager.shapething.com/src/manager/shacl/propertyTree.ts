import type { NamedNode, Quad_Subject, Term } from "@rdfjs/types";
import { arrayMove } from "@dnd-kit/sortable";
import { owl, rdf, rdfs, sh, xsd } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { commitEdit, isOwn, ownGraph } from "../data-model/editGraphs.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { factory, termKey, type Resource } from "../data-model/rdf.ts";

// A shape's properties as a tree, nested by sh:group and ordered by sh:order, and moving them by
// drag and drop. The same rules as the renderer's st:PropertyEditor (its PropertyEditor/tree.ts),
// copied: the form a shape renders as has this structure, so the tree shows it as it will be.

/**
 * One row of the tree, flattened: a property shape of the shape, or a sh:PropertyGroup that
 * (transitively) holds one. `depth` and `parentId` are what nesting by sh:group amounts to once
 * flattened: the list dnd-kit sorts is this flat array.
 */
export type TreeItem = {
  id: string;
  term: Quad_Subject;
  kind: "property" | "group";
  depth: number;
  parentId: string | null;
};

export type PropertyTree = {
  items: TreeItem[];
  // Every group the tree doesn't show (none of the shape's properties is in it, not even further
  // down), offered as drop targets to start using one.
  unusedGroups: Quad_Subject[];
};

const isNode = (term: Term): term is Quad_Subject =>
  term.termType === "NamedNode" || term.termType === "BlankNode";

function groupOf(node: Term, store: RdfStore): Quad_Subject | undefined {
  return store
    .getQuads(node as Quad_Subject, sh("group"))
    .map((quad) => quad.object)
    .find(isNode);
}

// A group whose sh:group chain loops back to itself has no usable parent: it shows at the top
// rather than not at all.
function parentGroupOf(group: Quad_Subject, store: RdfStore): Quad_Subject | undefined {
  const seen = new Set([termKey(group)]);
  let current = groupOf(group, store);
  while (current) {
    if (seen.has(termKey(current))) return undefined;
    seen.add(termKey(current));
    current = groupOf(current, store);
  }
  return groupOf(group, store);
}

const orderOf = (node: Quad_Subject, store: RdfStore) => {
  const value = parseFloat(store.getQuads(node, sh("order"))[0]?.object.value ?? "");
  return Number.isNaN(value) ? 0 : value;
};

// As the renderer sorts a node's children: sh:order, none counting as 0, ties in incoming order.
function byOrder(nodes: Quad_Subject[], store: RdfStore): Quad_Subject[] {
  return nodes
    .map((node, index) => ({ node, index, order: orderOf(node, store) }))
    .sort((a, b) => a.order - b.order || a.index - b.index)
    .map(({ node }) => node);
}

// Every node declared a sh:PropertyGroup or used as one.
function allGroups(store: RdfStore): Quad_Subject[] {
  const groups = new Map<string, Quad_Subject>();
  for (const { subject } of store.getQuads(null, rdf("type"), sh("PropertyGroup"))) {
    groups.set(termKey(subject), subject);
  }
  for (const { object } of store.getQuads(null, sh("group"))) {
    if (isNode(object)) groups.set(termKey(object), object);
  }
  return [...groups.values()];
}

/**
 * `properties` (the shape's sh:property values) nested under their sh:group, each group under its
 * own sh:group in turn, every level in sh:order: the structure the shape's form shows them in.
 */
export function readTree(properties: Term[], store: RdfStore): PropertyTree {
  const children = new Map<string | null, Quad_Subject[]>();
  const kinds = new Map<string, TreeItem["kind"]>();
  const addChild = (parent: Quad_Subject | undefined, child: Quad_Subject) => {
    const key = parent ? termKey(parent) : null;
    children.set(key, [...(children.get(key) ?? []), child]);
  };

  for (const property of properties.filter(isNode)) {
    const key = termKey(property);
    if (kinds.has(key)) continue;
    kinds.set(key, "property");
    let parent = groupOf(property, store);
    addChild(parent, property);
    // Every group up the chain is in use, and hangs under its own parent group.
    while (parent && !kinds.has(termKey(parent))) {
      kinds.set(termKey(parent), "group");
      const grandParent = parentGroupOf(parent, store);
      addChild(grandParent, parent);
      parent = grandParent;
    }
  }

  const items: TreeItem[] = [];
  const flatten = (parent: Quad_Subject | null, depth: number) => {
    const parentId = parent ? termKey(parent) : null;
    for (const node of byOrder(children.get(parentId) ?? [], store)) {
      const id = termKey(node);
      items.push({ id, term: node, kind: kinds.get(id)!, depth, parentId });
      flatten(node, depth + 1);
    }
  };
  flatten(null, 0);

  const unusedGroups = byOrder(
    allGroups(store).filter((group) => !kinds.has(termKey(group))),
    store,
  );
  return { items, unusedGroups };
}

/**
 * `items` without the descendants of `ids`: a dragged group takes its contents along, a collapsed
 * one hides them.
 */
export function removeChildrenOf(items: TreeItem[], ...ids: string[]): TreeItem[] {
  const excluded = new Set(ids);
  return items.filter((item) => {
    if (item.parentId !== null && excluded.has(item.parentId)) {
      excluded.add(item.id);
      return false;
    }
    return true;
  });
}

export type Projection = { depth: number; parentId: string | null };

/**
 * Where the dragged row would land if dropped on `overId` now: its place among the rows, and its
 * depth from how far it was dragged sideways. Clamped so it can only end up inside a group (never
 * a property), and never above the depth of the row after it (it would otherwise sit between a
 * group's children without being in that group). From dnd-kit's sortable tree example. `items`
 * must already leave out the dragged row's children (see removeChildrenOf).
 */
export function getProjection(
  items: TreeItem[],
  activeId: string,
  overId: string,
  dragOffset: number,
  indentationWidth: number,
): Projection | undefined {
  const activeIndex = items.findIndex((item) => item.id === activeId);
  const overIndex = items.findIndex((item) => item.id === overId);
  if (activeIndex === -1 || overIndex === -1) return undefined;

  const activeItem = items[activeIndex];
  const moved = arrayMove(items, activeIndex, overIndex);
  const previous: TreeItem | undefined = moved[overIndex - 1];
  const next: TreeItem | undefined = moved[overIndex + 1];

  const maxDepth = previous ? previous.depth + (previous.kind === "group" ? 1 : 0) : 0;
  const minDepth = next ? next.depth : 0;
  const projected = activeItem.depth + Math.round(dragOffset / indentationWidth);
  const depth = Math.min(Math.max(projected, minDepth), maxDepth);

  const parentId = (() => {
    if (depth === 0 || !previous) return null;
    if (depth === previous.depth) return previous.parentId;
    if (depth > previous.depth) return previous.id;
    return (
      moved
        .slice(0, overIndex)
        .reverse()
        .find((item) => item.depth === depth)?.parentId ?? null
    );
  })();

  return { depth, parentId };
}

// The data model with its own graph changed by `change`, which writes in the data model's graph.
function editOwn(dataModel: DataModel, change: (graph: RdfStore, own: NamedNode) => void) {
  const graph = ownGraph(dataModel);
  change(graph, dataModel.dataModelIRI);
  return commitEdit(dataModel, graph);
}

function setGroup(
  node: Quad_Subject,
  group: Quad_Subject | undefined,
  graph: RdfStore,
  own: NamedNode,
) {
  for (const quad of graph.getQuads(node, sh("group"), null, own)) graph.removeQuad(quad);
  if (group) graph.addQuad(factory.quad(node, sh("group"), group, own));
}

// Renumbers `nodes` 1..n in the order given. A node already at its new place is left as it is.
/**
 * Numbers `nodes`, siblings in their new order, 1..n. A fixed one (`fixed`: another shape's, or
 * not the data model's own) keeps its sh:order, and the others around it are numbered to fit:
 * after it, and before the next fixed one, in decimals when the whole numbers between run out.
 */
function writeOrder(
  nodes: Quad_Subject[],
  graph: RdfStore,
  own: NamedNode,
  fixed: (node: Quad_Subject) => boolean,
  // Where a fixed one's order is read: the whole data model, imports included.
  store: RdfStore = graph,
) {
  const orderOf = (node: Quad_Subject) => {
    const value = parseFloat(store.getQuads(node, sh("order"))[0]?.object.value ?? "");
    return Number.isNaN(value) ? undefined : value;
  };
  let lower = 0;
  let index = 0;
  while (index < nodes.length) {
    if (fixed(nodes[index])) {
      lower = orderOf(nodes[index]) ?? lower;
      index++;
      continue;
    }
    // A run of the ones to number, up to the next fixed one with an order.
    let end = index;
    while (end < nodes.length && !fixed(nodes[end])) end++;
    const run = nodes.slice(index, end);
    const upperNode = nodes.slice(end).find((node) => fixed(node) && orderOf(node) !== undefined);
    const upper = upperNode && orderOf(upperNode);
    const step =
      upper === undefined || upper - lower > run.length ? 1 : (upper - lower) / (run.length + 1);
    run.forEach((node, offset) => {
      const position = lower + step * (offset + 1);
      const current = graph.getQuads(node, sh("order"), null, own);
      if (current.length === 1 && parseFloat(current[0].object.value) === position) return;
      for (const quad of current) graph.removeQuad(quad);
      const datatype = Number.isInteger(position) ? xsd("integer") : xsd("decimal");
      graph.addQuad(
        factory.quad(node, sh("order"), factory.literal(String(position), datatype), own),
      );
    });
    lower = lower + step * run.length;
    index = end;
  }
}

/**
 * Gives `nodes[index]` an sh:order that puts it there among its siblings, touching as few of them as
 * it can: a group is shared by every shape that uses it, so a sibling's order matters elsewhere too.
 * A missing order counts as 0, as the renderer sorts. Between the sibling above and the one below
 * if they leave room: a whole number where one fits, else halfway. Without room (ties, such as
 * siblings without an order), it goes after the one above, and the ones after it move up just as far
 * as they must to stay after it. False when a fixed one would have to move.
 */
function placeOrder(
  nodes: Quad_Subject[],
  index: number,
  graph: RdfStore,
  own: NamedNode,
  store: RdfStore,
  fixed: (node: Quad_Subject) => boolean,
): boolean {
  const orders = nodes.map((node) => orderOf(node, store));
  const above = index > 0 ? orders[index - 1] : undefined;
  const below = index < nodes.length - 1 ? orders[index + 1] : undefined;
  const writes = new Map<Quad_Subject, number>();

  if (below === undefined) {
    // Last: after the one above, or as it is when alone.
    if (above !== undefined && orders[index] <= above)
      writes.set(nodes[index], Math.floor(above) + 1);
  } else if (above === undefined ? below > 0 || orders[index] < below : below > above) {
    if (above === undefined) {
      if (orders[index] >= below) writes.set(nodes[index], below - 1);
    } else {
      const whole = Math.floor(above) + 1;
      writes.set(nodes[index], whole < below ? whole : (above + below) / 2);
    }
  } else {
    let previous = above === undefined ? 0 : Math.floor(above) + 1;
    writes.set(nodes[index], previous);
    for (let next = index + 1; next < nodes.length && orders[next] <= previous; next++) {
      if (fixed(nodes[next])) return false;
      previous += 1;
      writes.set(nodes[next], previous);
    }
  }

  for (const [node, position] of writes) {
    const current = graph.getQuads(node, sh("order"), null, own);
    if (current.length === 1 && parseFloat(current[0].object.value) === position) continue;
    for (const quad of current) graph.removeQuad(quad);
    const datatype = Number.isInteger(position) ? xsd("integer") : xsd("decimal");
    graph.addQuad(
      factory.quad(node, sh("order"), factory.literal(String(position), datatype), own),
    );
  }
  return true;
}

/**
 * The data model after dropping the row `activeId` on `overId` at `projection`: it moves into the
 * projected parent group (sh:group), and gets an sh:order between its new neighbours (placeOrder),
 * which keep theirs. `items` is the whole tree, children included.
 */
export function moveItem(
  dataModel: DataModel,
  items: TreeItem[],
  activeId: string,
  overId: string,
  projection: Projection,
  // Rows whose sh:order stays: by default those not in the data model's own graph.
  fixed: (node: Quad_Subject) => boolean = (node) => !isOwn(dataModel, node as Resource),
): DataModel {
  const flattened = removeChildrenOf(items, activeId);
  const activeIndex = flattened.findIndex((item) => item.id === activeId);
  const overIndex = flattened.findIndex((item) => item.id === overId);
  if (activeIndex === -1 || overIndex === -1) return dataModel;

  const moved = arrayMove(flattened, activeIndex, overIndex).map((item) =>
    item.id === activeId ? { ...item, parentId: projection.parentId } : item,
  );
  const active = moved[overIndex];
  const parent = moved.find((item) => item.id === projection.parentId);
  const siblings = moved.filter((item) => item.parentId === projection.parentId);

  return editOwn(dataModel, (graph, own) => {
    setGroup(active.term, parent?.term, graph, own);
    const nodes = siblings.map((item) => item.term);
    const index = siblings.findIndex((item) => item.id === activeId);
    // The moved row, and the ones after it only as far as they must move; all of its siblings only
    // when a fixed one stands in the way.
    if (!placeOrder(nodes, index, graph, own, dataModel.store, fixed)) {
      writeOrder(nodes, graph, own, fixed, dataModel.store);
    }
  });
}

/**
 * Whether `node` can go in `group` without a sh:group cycle: `group` isn't `node` itself or
 * somewhere inside it.
 */
export function canMoveInto(node: Quad_Subject, group: Quad_Subject, store: RdfStore) {
  const seen = new Set<string>();
  let current: Quad_Subject | undefined = group;
  while (current && !seen.has(termKey(current))) {
    if (current.equals(node)) return false;
    seen.add(termKey(current));
    current = groupOf(current, store);
  }
  return true;
}

/**
 * The data model with `node` in a group not used yet, first in line there. Unchanged when that
 * would make a group contain itself (see canMoveInto).
 */
export function moveIntoGroup(
  dataModel: DataModel,
  node: Quad_Subject,
  group: Quad_Subject,
): DataModel {
  if (!canMoveInto(node, group, dataModel.store)) return dataModel;
  return editOwn(dataModel, (graph, own) => {
    setGroup(node, group, graph, own);
    writeOrder([node], graph, own, () => false);
  });
}

// The shapes whose property shapes a node of this shape's class must meet too: the shapes of its
// target classes' superclasses, nearest first.
export function inheritedShapes({ store }: DataModel, shape: Resource): Resource[] {
  const found = new Map<string, Resource>();
  const add = (term: Term) => {
    if (term.termType !== "NamedNode" && term.termType !== "BlankNode") return;
    if (!term.equals(shape) && !found.has(termKey(term))) found.set(termKey(term), term);
  };
  // A class that is its own shape targets itself.
  const targets: Term[] = [
    ...store.getQuads(shape, sh("targetClass")).map(({ object }) => object),
    ...(store.getQuads(shape, rdf("type"), rdfs("Class")).length ||
    store.getQuads(shape, rdf("type"), owl("Class")).length
      ? [shape]
      : []),
  ];
  const seen = new Set(targets.map(termKey));
  let level = targets;
  while (level.length) {
    const next: Term[] = [];
    for (const cls of level) {
      for (const { object } of store.getQuads(cls as Quad_Subject, rdfs("subClassOf"))) {
        if (object.termType !== "NamedNode" || seen.has(termKey(object))) continue;
        seen.add(termKey(object));
        next.push(object);
      }
    }
    for (const cls of next) {
      for (const { subject } of store.getQuads(null, sh("targetClass"), cls)) add(subject);
      if (store.getQuads(cls, rdf("type"), sh("NodeShape")).length) add(cls);
    }
    level = next;
  }
  return [...found.values()];
}

// How many property shapes a shape's Properties tab lists: its own and those it inherits
// (inheritedShapes), each once. The sidebar's row counts the same.
export function shapePropertyCount(dataModel: DataModel, shape: Resource): number {
  const keys = new Set<string>();
  for (const from of [shape, ...inheritedShapes(dataModel, shape)]) {
    for (const { object } of dataModel.store.getQuads(from, sh("property"))) {
      if (object.termType === "NamedNode" || object.termType === "BlankNode") {
        keys.add(termKey(object));
      }
    }
  }
  return keys.size;
}
