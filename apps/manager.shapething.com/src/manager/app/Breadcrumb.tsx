import { Localized } from "@fluent/react";
import { Suspense } from "react";
import { Link, useMatch } from "react-router";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import type { Resource } from "../data-model/rdf.ts";
import { segmentToTerm, termToSegment } from "../data-model/segments.ts";
import { findTrail, type TreeNode } from "../data-model/tree.ts";
import { useNavigation } from "./navigation/navigation.ts";
import { findListTab, type ListTab } from "../shacl/listTabs.ts";
import { GROUP, useItemLabel } from "../shacl/subjectPages.tsx";
import { graphKindMessage, useGraphTypes } from "./graphTypes.ts";
import { NAMED_GRAPH_PATH } from "./NamedGraphPage.tsx";
import { resourcePath } from "../hierarchy/ResourcePage.tsx";
import { ResourceLabel } from "../hierarchy/resourceLabel.tsx";
import { NEW } from "./edit/routes.ts";
import { classPath, subjectPath, type Origin, type SubjectKind } from "./paths.ts";
import { termTitle, useTermLabel } from "./termLabel.ts";

type Selection = {
  segment: string;
  origin: Origin;
  linkTo: (segment: string) => string;
  // What the page is of, to find it in the sidebar's tree: a shape row there is a shape (or a class
  // that is its own shape), a class row a class.
  kind: "shape" | "class";
  // The open tab (its label a message id), and the item open in it.
  tab?: { path: string; label: string; listTab?: ListTab };
  item?: string;
  // The item is a group of the shape's properties, not a property.
  group?: boolean;
  // The item's mark: a property shape's square, an OWL property's circle, a group's mark. Other
  // tabs' items (queries, rules) have none.
  itemMark?: "class" | "shape" | "group";
};

const notNew = (segment: string | undefined) => (segment === NEW ? undefined : segment);

const kinds: readonly string[] = ["shape", "class"] satisfies SubjectKind[];

function useSelection(): Selection | undefined {
  const shapes = useMatch("/shapes/:origin/:kind/:segment/:tab?/:item?/*")?.params;
  // A group of a shape's properties is below the Properties tab, after GROUP.
  const group = useMatch(`/shapes/:origin/shape/:segment/properties/${GROUP}/:group/*`)?.params;
  const knowledge = useMatch("/knowledge/:origin/:segment/:tab?/:item?/*")?.params;

  if (shapes?.kind && kinds.includes(shapes.kind) && shapes.segment) {
    const origin = shapes.origin as Origin;
    const kind = shapes.kind as SubjectKind;
    const listTab = findListTab(shapes.tab);
    return {
      segment: shapes.segment,
      origin,
      linkTo: (segment) => subjectPath(origin, kind, segment),
      kind,
      tab: listTab && { path: shapes.tab!, label: listTab.label, listTab },
      item: notNew(group ? group.group : shapes.item),
      group: !!group,
      itemMark: group ? "group" : shapes.tab === "properties" ? "shape" : undefined,
    };
  }
  const segment = notNew(knowledge?.segment);
  if (knowledge && segment) {
    const origin = knowledge.origin as Origin;
    return {
      segment,
      origin,
      linkTo: (segment) => classPath(origin, segment),
      kind: "class",
      tab:
        knowledge.tab === "properties"
          ? { path: "properties", label: "tab-properties" }
          : undefined,
      item: notNew(knowledge.item),
      itemMark: knowledge.tab === "properties" ? "class" : undefined,
    };
  }
  return undefined;
}

// Where the page sits in the sidebar's tree: the classes above it, and the shape, then its tab and
// the item open in it. The start page has its own (DataModelBreadcrumb).
export function Breadcrumb() {
  // The start page, the named graph's own, and its edit dialog.
  const atStart = useMatch("/");
  const editing = useMatch("/edit");
  const selection = useSelection();
  const resource = notNew(useMatch("/data/:resource/*")?.params.resource);
  if (atStart ?? editing) return <NamedGraphBreadcrumb />;
  if (resource) return <NamedGraphBreadcrumb resource={resource} />;
  if (!selection) return null;

  return (
    <Localized id="breadcrumb" attrs={{ "aria-label": true }}>
      <nav className="st-breadcrumb">
        <ol>
          {/* Keyed by page, not only by subject: a class that is a shape too has the same segment
              on both, and switching between them must show the flat crumbs while the trail loads,
              instead of keeping the previous page on screen. */}
          <Suspense
            key={`${selection.linkTo(selection.segment)}`}
            fallback={<Crumbs selection={selection} />}
          >
            <TreeTrail selection={selection} />
          </Suspense>
        </ol>
      </nav>
    </Localized>
  );
}

function GraphTypeCrumb({ type }: { type: Resource }) {
  const termLabel = useTermLabel();
  const kind = graphKindMessage(type);
  return kind ? <Localized id={kind} /> : termLabel(type);
}

// The start page, the graph's own, in no perspective: a chip as a perspective has. Named after
// what the graph is, its rdf:type (each of them, as the heading below shows), or a named graph when
// it declares none yet. On a resource's page, such as a concept's, the resource after it.
function NamedGraphBreadcrumb({ resource }: { resource?: string }) {
  const { types } = useGraphTypes();
  const dataModel = useDataModel();
  const term = resource ? segmentToTerm(resource, dataModel) : undefined;
  return (
    <Localized id="breadcrumb" attrs={{ "aria-label": true }}>
      <nav className="st-breadcrumb">
        <ol>
          {types.length === 0 ? (
            <li className="st-breadcrumb__perspective">
              <Link to={NAMED_GRAPH_PATH}>
                <Localized id="named-graph" />
              </Link>
            </li>
          ) : (
            types.map((type) => (
              <li key={type.value} className="st-breadcrumb__perspective">
                <Link to={NAMED_GRAPH_PATH} title={termTitle(type, dataModel)}>
                  <GraphTypeCrumb type={type} />
                </Link>
              </li>
            ))
          )}
          {term && (
            <Suspense fallback={<Crumb term={term} to={resourcePath(resource!)} />}>
              <ResourceLabel term={term}>
                {(label) => <Crumb term={term} to={resourcePath(resource!)} label={label} />}
              </ResourceLabel>
            </Suspense>
          )}
        </ol>
      </nav>
    </Localized>
  );
}

function TreeTrail({ selection }: { selection: Selection }) {
  const dataModel = useDataModel();
  const navigation = useNavigation();
  const selected = segmentToTerm(selection.segment, dataModel);
  // The URL segment arrives decoded, so compare by term, and a blank node by its content id.
  const isTarget = (node: TreeNode) =>
    !!selected &&
    (selection.kind === "shape"
      ? node.kind === "shape" || !!node.alsoShape
      : node.kind === "class") &&
    node.term.termType === selected.termType &&
    (selected.termType === "NamedNode"
      ? node.term.value === selected.value
      : termToSegment(node.term, dataModel) === termToSegment(selected, dataModel));
  const trail = findTrail(
    [...navigation.classes, ...navigation.shapesWithoutClass, ...navigation.anonymousClasses],
    isTarget,
  );
  return <Crumbs trail={trail} selection={selection} />;
}

// A row's own page, as the sidebar's row links: a shape's (or a class that is its own shape's), a
// class's in Knowledge; none for a row that only holds others.
function nodePath(node: TreeNode, dataModel: DataModel): string | undefined {
  if (node.inert || !node.origin) return undefined;
  const segment = termToSegment(node.term, dataModel);
  return node.kind === "shape" || node.alsoShape
    ? subjectPath(node.origin, "shape", segment)
    : classPath(node.origin, segment);
}

// The trail found, or else the page's own crumb alone.
function Crumbs({ trail = [], selection }: { trail?: TreeNode[]; selection: Selection }) {
  const dataModel = useDataModel();
  const self = segmentToTerm(selection.segment, dataModel);
  // Each a class or a shape, with the sidebar's mark for it.
  const crumbs: { term: Resource; to?: string; mark: "class" | "shape" }[] = trail.length
    ? trail.map((node, index) => ({
        term: node.term,
        mark:
          index === trail.length - 1
            ? selection.kind
            : node.kind === "shape" || node.alsoShape
              ? "shape"
              : "class",
        // The last is the page itself: in its own perspective, as the URL has it.
        to:
          index === trail.length - 1
            ? selection.linkTo(termToSegment(node.term, dataModel))
            : nodePath(node, dataModel),
      }))
    : self
      ? [{ term: self, to: selection.linkTo(termToSegment(self, dataModel)), mark: selection.kind }]
      : [];

  return (
    <>
      {crumbs.map(({ term, to, mark }, index) => (
        <Crumb key={index} term={term} to={to} mark={mark} />
      ))}
      {self && selection.tab && <TabCrumbs self={self} selection={selection} />}
    </>
  );
}

// `to`: none for a row without a page of its own, which shows as text. `mark`: the sidebar's mark
// before it: a circle for a class or property, a square for a shape, the group mark for a group.
function Crumb({
  term,
  to,
  label,
  mark,
}: {
  term: Resource;
  to?: string;
  label?: string;
  mark?: "class" | "shape" | "group";
}) {
  const dataModel = useDataModel();
  const termLabel = useTermLabel();
  const text = (
    <>
      {mark && <span className={`st-tree__icon st-tree__icon--${mark}`} aria-hidden="true" />}
      {label ?? termLabel(term)}
    </>
  );
  return (
    <li>
      {to ? (
        <Link to={to} title={termTitle(term, dataModel)}>
          {text}
        </Link>
      ) : (
        <span title={termTitle(term, dataModel)}>{text}</span>
      )}
    </li>
  );
}

function TabCrumbs({ self, selection }: { self: Resource; selection: Selection }) {
  const dataModel = useDataModel();
  const itemLabel = useItemLabel(selection.tab?.listTab);
  const tabPath = `${selection.linkTo(termToSegment(self, dataModel))}/${selection.tab!.path}`;
  const item = selection.item ? segmentToTerm(selection.item, dataModel) : undefined;
  const termLabel = useTermLabel();

  return (
    <>
      <li>
        <Link to={tabPath}>
          <Localized id={selection.tab!.label} />
        </Link>
      </li>
      {item && (
        <Crumb
          term={item}
          to={`${tabPath}/${selection.group ? `${GROUP}/` : ""}${termToSegment(item, dataModel)}`}
          label={selection.group ? termLabel(item) : itemLabel(item)}
          mark={selection.itemMark}
        />
      )}
    </>
  );
}
