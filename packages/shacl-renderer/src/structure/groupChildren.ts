import type { Quad_Subject, Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { sh, st } from "@/helpers/namespaces.ts";
import { termKey } from "@/helpers/termKey.ts";
import type { ChoiceElement } from "@/structure/ChoiceElement.ts";
import { GroupUIElement } from "@/structure/GroupUIElement.ts";
import { hasGroupType, isPropertyGroup } from "@/structure/groupTypes.ts";
import { createIdentityMemo } from "@/structure/memo.ts";
import type { PropertyUIElement } from "@/structure/PropertyUIElement.ts";
import type { Widgets } from "@/widgets/types.ts";

type Child = PropertyUIElement | ChoiceElement | GroupUIElement;

const memo = createIdentityMemo<Child[]>();

/**
 * Buckets a flat list of a shape's children (as returned by NodeUIElement.children()/
 * childrenForShape()) into a tree by sh:group: a PropertyUIElement carrying sh:group nests under
 * the GroupUIElement for that group node, and a group whose own node carries sh:group nests under
 * ITS parent group the same way (nested groups, per shacl-renderer's convention: a group is just
 * another sh:PropertyGroup node pointing at its parent via sh:group). Every level - the top level,
 * and each group's own children - is stably sorted by sh:order, defaulting absent values to 0, so
 * a shapes graph with no sh:order/sh:group at all sorts identically to today's flat, unordered
 * rendering. ChoiceElements are never grouped (mirrors shacl-renderer: sh:or/xone lives at the
 * node level, not inside a group) but still participate in top-level ordering.
 *
 * Shape graphs are assumed acyclic, same as the rest of this codebase (no cycle guard) - see
 * childrenForShape.ts.
 *
 * A group is otherwise only found through a property in it, so one with no properties yet would
 * never show. The st:missingPropertiesGroup of each of `nodeShapes` is the exception when it is an
 * st:AddPropertyGroup: its button is how someone adds those properties, so it is part of the tree
 * from the start - empty, until there are any. Any other missing-properties group shows only once
 * a property is in it, like every other group.
 *
 * Memoized per `elements` array (by identity) - the bucketing reads only shape metadata, and
 * childrenForShape() already hands back the same array for the same inputs, so a render calling
 * groupChildren(node.children(), ...) every time gets the same GroupUIElement instances back too.
 */
export function groupChildren(
  elements: (PropertyUIElement | ChoiceElement)[],
  shapesGraph: RdfStore,
  dataGraph: RdfStore,
  focusNode: Quad_Subject,
  widgets: Widgets,
  nodeShapes: readonly Quad_Subject[] = [],
): Child[] {
  const key = [focusNode, ...nodeShapes].map(termKey).join(" ");
  return memo([elements, shapesGraph, dataGraph, widgets], key, () =>
    buildGroupTree(elements, shapesGraph, dataGraph, focusNode, widgets, nodeShapes),
  );
}

function buildGroupTree(
  elements: (PropertyUIElement | ChoiceElement)[],
  shapesGraph: RdfStore,
  dataGraph: RdfStore,
  focusNode: Quad_Subject,
  widgets: Widgets,
  nodeShapes: readonly Quad_Subject[],
): Child[] {
  // Discover every group node reachable from a grouped property's sh:group, walking each group's
  // own sh:group up its ancestor chain - so a nested group is found even when nothing is assigned
  // to it directly, only to a deeper subgroup.
  const groupNodes = new Map<string, Term>();
  const frontier: Term[] = [];
  for (const element of elements) {
    if (element.kind !== "property") continue;
    const groupTerm = element.get(sh("group"));
    if (groupTerm) frontier.push(groupTerm);
  }
  for (const shape of nodeShapes) {
    for (const quad of shapesGraph.getQuads(shape, st("missingPropertiesGroup"))) {
      if (hasGroupType(quad.object, st("AddPropertyGroup"), [shapesGraph])) {
        frontier.push(quad.object);
      }
    }
  }
  while (frontier.length) {
    const node = frontier.pop()!;
    const key = termKey(node);
    if (groupNodes.has(key)) continue;
    groupNodes.set(key, node);
    const parent = shapesGraph.getQuads(node, sh("group"))[0]?.object;
    if (parent) frontier.push(parent);
  }

  for (const node of groupNodes.values()) {
    if (!isPropertyGroup(node, [shapesGraph])) {
      throw new Error(`Missing sh:PropertyGroup definition for ${node.value}`);
    }
  }

  const groups = new Map<string, GroupUIElement>();
  for (const node of groupNodes.values()) {
    groups.set(
      termKey(node),
      new GroupUIElement({
        shapesGraph,
        dataGraph,
        widgetRegistry: widgets,
        focusNode,
        node,
        children: [],
      }),
    );
  }

  const topLevel: Child[] = [];
  for (const element of elements) {
    const groupTerm = element.kind === "property" ? element.get(sh("group")) : undefined;
    const group = groupTerm && groups.get(termKey(groupTerm));
    (group ? group.children : topLevel).push(element);
  }

  for (const group of groups.values()) {
    const parentTerm = shapesGraph.getQuads(group.node, sh("group"))[0]?.object;
    const parent = parentTerm && groups.get(termKey(parentTerm));
    (parent ? parent.children : topLevel).push(group);
  }

  for (const group of groups.values()) {
    group.children = sortByOrder(group.children, shapesGraph);
  }
  return sortByOrder(topLevel, shapesGraph);
}

function order(element: Child, shapesGraph: RdfStore): number {
  if (element.kind === "property") return element.get(sh("order")) ?? 0;

  const node = element.kind === "group" ? element.node : element.shape;
  const value = shapesGraph.getQuads(node, sh("order"))[0]?.object.value;
  const parsed = value !== undefined ? parseFloat(value) : NaN;
  return Number.isNaN(parsed) ? 0 : parsed;
}

function sortByOrder(children: Child[], shapesGraph: RdfStore): Child[] {
  return children
    .map((child, index) => ({ child, index, order: order(child, shapesGraph) }))
    .sort((a, b) => a.order - b.order || a.index - b.index)
    .map(({ child }) => child);
}
