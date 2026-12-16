import type { NamedNode } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { select } from "@shapething/shacl-renderer";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { termKey, type Resource } from "../data-model/rdf.ts";
import { unionMembers } from "../data-model/rdfList.ts";
import { cached, useCached } from "../data-model/storeCache.ts";
import { buildTree, type TreeNode } from "../data-model/tree.ts";
import { superClasses } from "./superClasses.ts";
import propertyIndexQuery from "./queries/propertyIndex.rq";

export type PropertyIndex = {
  byDomain: Map<string, NamedNode[]>;
  subProperties: Map<string, NamedNode[]>;
  superProperties: Map<string, NamedNode[]>;
};

const push = (map: Map<string, NamedNode[]>, key: string, value: NamedNode) => {
  const list = map.get(key) ?? [];
  if (!list.some((known) => known.equals(value))) list.push(value);
  map.set(key, list);
};

type IndexSource = Pick<DataModel, "store" | "dataModelIRI">;

export async function loadPropertyIndex({
  store,
  dataModelIRI,
}: IndexSource): Promise<PropertyIndex> {
  const index: PropertyIndex = {
    byDomain: new Map(),
    subProperties: new Map(),
    superProperties: new Map(),
  };
  const rows = await select(propertyIndexQuery, store, { dataModel: dataModelIRI });
  // A schema.org domainIncludes is the fallback for a property without an rdfs:domain.
  const hasDomain = new Set(rows.filter((row) => row.domain).map((row) => termKey(row.property)));
  for (const { property, domain, includedDomain, superProperty } of rows) {
    if (domain) {
      push(index.byDomain, termKey(domain), property);
      // `rdfs:domain [ owl:unionOf ( A B ) ]`: the property is about an A or a B, so A's and B's
      // own pages list it too.
      for (const member of unionMembers(store, domain)) {
        push(index.byDomain, termKey(member), property);
      }
    }
    if (includedDomain && !hasDomain.has(termKey(property))) {
      push(index.byDomain, termKey(includedDomain), property);
    }
    if (superProperty) {
      push(index.subProperties, termKey(superProperty), property);
      push(index.superProperties, termKey(property), superProperty);
    }
  }
  return index;
}

export const propertyIndex = (dataModel: IndexSource): Promise<PropertyIndex> =>
  cached(dataModel.store, "propertyIndex", () => loadPropertyIndex(dataModel));

// Per index and class, so typing in a filter or re-rendering doesn't rebuild them: RDA's classes
// have tens of thousands of rows. An edit makes a new store, so a new index.
const treeCache = new WeakMap<PropertyIndex, Map<string, TreeNode[]>>();
const inheritedCache = new WeakMap<
  RdfStore,
  WeakMap<PropertyIndex, Map<string, InheritedProperties[]>>
>();

const memo = <K extends WeakKey, T>(
  cache: WeakMap<K, Map<string, T>>,
  owner: K,
  key: string,
  build: () => T,
): T => {
  let map = cache.get(owner);
  if (!map) cache.set(owner, (map = new Map()));
  if (!map.has(key)) map.set(key, build());
  return map.get(key)!;
};

// The properties with rdfs:domain `cls`, or a union with `cls` in it (or an imported
// schema:domainIncludes, see above), with their sub-properties nested below them: under RDFS a
// sub-property has its super-property's domain too. Siblings sort by IRI.
export function classPropertyTree(index: PropertyIndex, cls: Resource): TreeNode[] {
  return memo(treeCache, index, termKey(cls), () => buildClassPropertyTree(index, cls));
}

function buildClassPropertyTree(index: PropertyIndex, cls: Resource): TreeNode[] {
  const reached = new Map<string, NamedNode>();
  const queue = [...(index.byDomain.get(termKey(cls)) ?? [])];
  while (queue.length > 0) {
    const property = queue.shift()!;
    if (reached.has(termKey(property))) continue;
    reached.set(termKey(property), property);
    queue.push(...(index.subProperties.get(termKey(property)) ?? []));
  }

  const rows = [...reached.values()]
    .sort((a, b) => a.value.localeCompare(b.value))
    .flatMap((property): { property: NamedNode; parent?: NamedNode }[] => {
      const parents = (index.superProperties.get(termKey(property)) ?? []).filter((parent) =>
        reached.has(termKey(parent)),
      );
      return parents.length > 0
        ? parents.map((parent) => ({ property, parent }))
        : [{ property, parent: undefined }];
    });
  return buildTree(rows, (row) => row.property);
}

export function useClassPropertyTree(cls: Resource): TreeNode[] {
  return classPropertyTree(useCached(propertyIndex(useDataModel())), cls);
}

// What a class inherits: per superclass, nearest first, the properties it has as domain, without
// those the class itself or a nearer superclass already lists. Superclasses with none are left out.
export type InheritedProperties = { from: Resource; nodes: TreeNode[] };

export function inheritedPropertyTrees(
  index: PropertyIndex,
  store: RdfStore,
  cls: Resource,
): InheritedProperties[] {
  let byIndex = inheritedCache.get(store);
  if (!byIndex) inheritedCache.set(store, (byIndex = new WeakMap()));
  return memo(byIndex, index, termKey(cls), () => buildInheritedPropertyTrees(index, store, cls));
}

function buildInheritedPropertyTrees(
  index: PropertyIndex,
  store: RdfStore,
  cls: Resource,
): InheritedProperties[] {
  const shown = new Set<string>();
  const remember = (nodes: TreeNode[]) => {
    for (const node of nodes) {
      shown.add(termKey(node.term));
      remember(node.children);
    }
  };
  remember(classPropertyTree(index, cls));
  return superClasses(store, cls).flatMap((from) => {
    const prune = (nodes: TreeNode[]): TreeNode[] =>
      nodes.flatMap((node) =>
        shown.has(termKey(node.term))
          ? prune(node.children)
          : [{ ...node, children: prune(node.children) }],
      );
    const nodes = prune(classPropertyTree(index, from));
    remember(nodes);
    return nodes.length > 0 ? [{ from, nodes }] : [];
  });
}

export function useInheritedPropertyTrees(cls: Resource): InheritedProperties[] {
  const dataModel = useDataModel();
  return inheritedPropertyTrees(useCached(propertyIndex(dataModel)), dataModel.store, cls);
}
