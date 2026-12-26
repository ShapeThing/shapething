import { Localized, useLocalization } from "@fluent/react";
import { Suspense, type ReactNode } from "react";
import { Link, useLocation, useMatch, useResolvedPath } from "react-router";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { useCached } from "../data-model/storeCache.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import type { Resource } from "../data-model/rdf.ts";
import { segmentToTerm, termToSegment } from "../data-model/segments.ts";
import { findTrail, type TreeNode } from "../data-model/tree.ts";
import { placementOf, useNavigation } from "./navigation/navigation.ts";
import { listTabs, type ListTab } from "../shacl/listTabs.ts";
import { GROUP, useItemLabel } from "../shacl/subjectPages.tsx";
import { NAMED_GRAPH_PATH } from "./NamedGraphPage.tsx";
import { resourcePath } from "../hierarchy/ResourcePage.tsx";
import { ancestorsOf } from "../hierarchy/queries.ts";
import { ResourceLabel, useHierarchy } from "../hierarchy/resourceLabel.tsx";
import { NEW } from "./edit/routes.ts";
import { topicById, topicTitle } from "../about/topics.ts";
import {
  ABOUT_PATH,
  aboutPath,
  classPath,
  formPath,
  subjectPath,
  type Origin,
  type SubjectKind,
} from "./paths.ts";
import { termTitle, useTermLabel } from "./termLabel.ts";

type Selection = {
  segment: string;
  origin: Origin;
  linkTo: (segment: string) => string;
  // What the page is of, to find it in the sidebar's tree: a shape row there is a shape (or a class
  // that is its own shape), a class row a class.
  kind: "shape" | "class";
  // The open tab: where it leads, the label it reads by (a message id), and - for a tab whose items
  // are listed by a query - that list's tab, which says how an item without a label reads.
  tab?: { to: string; label: string; listTab?: ListTab };
  item?: string;
  // The item is a group of the shape's properties, not a property.
  group?: boolean;
  // The item's mark: a property shape's square, an OWL property's circle, a group's mark. Other
  // tabs' items (an individual, a query, a rule) have none.
  itemMark?: "class" | "shape" | "group";
};

const notNew = (segment: string | undefined) => (segment === NEW ? undefined : segment);

const kinds: readonly string[] = ["shape", "class"] satisfies SubjectKind[];

// A tab of a subject's page, as its route declares it (see shacl/routes.tsx and owl/routes.tsx):
// the label it reads by (a message id), the mark before an item open in it, and - for a tab whose
// items are listed by a query - that list's tab, which says how an item without a label reads.
// Every tab of a page is here, so each one shows in the trail: a tab the breadcrumb did not know
// would leave its item hanging under the subject, as if the page had no tabs at all.
type TabCrumb = { label: string; listTab?: ListTab; itemMark?: "class" | "shape" };

const shapeTabs: Record<string, TabCrumb> = {
  meta: { label: "tab-meta" },
  properties: { label: "tab-properties", listTab: listTabs.properties, itemMark: "shape" },
  queries: { label: "tab-queries", listTab: listTabs.queries },
  rules: { label: "tab-rules", listTab: listTabs.rules },
};

const knowledgeTabs: Record<string, TabCrumb> = {
  meta: { label: "tab-meta" },
  // An OWL property is a circle in the sidebar, as its class is.
  properties: { label: "tab-properties", itemMark: "class" },
  individuals: { label: "tab-individuals" },
};

const findTab = (tabs: Record<string, TabCrumb>, path: string | undefined) =>
  path && Object.hasOwn(tabs, path) ? { path, ...tabs[path]! } : undefined;

function useSelection(): Selection | undefined {
  const shapes = useMatch("/shapes/:origin/:kind/:segment/:tab?/:item?/*")?.params;
  // A group of a shape's properties is below the Properties tab, after GROUP.
  const group = useMatch(`/shapes/:origin/shape/:segment/properties/${GROUP}/:group/*`)?.params;
  const knowledge = useMatch("/knowledge/:origin/:segment/:tab?/:item?/*")?.params;
  // A form for a class's instances, across the origins: the class, then the form, as a tab reads.
  const form = useMatch("/shapes/form/:class")?.params.class;
  const dataModel = useDataModel();

  // The form itself is the page, below the class it is for: its crumb is the last one, as a tab's
  // is on a subject's page.
  if (form) {
    const term = segmentToTerm(form, dataModel);
    const origin = (term && placementOf(dataModel, term).origin) ?? "managed";
    return {
      segment: form,
      origin,
      linkTo: (segment) => subjectPath(origin, "class", segment),
      kind: "class",
      tab: { to: formPath(form), label: "form-chip" },
    };
  }

  if (shapes?.kind && kinds.includes(shapes.kind) && shapes.segment) {
    const origin = shapes.origin as Origin;
    const kind = shapes.kind as SubjectKind;
    const tab = findTab(shapeTabs, shapes.tab);
    const linkTo = (segment: string) => subjectPath(origin, kind, segment);
    return {
      segment: shapes.segment,
      origin,
      linkTo,
      kind,
      tab: tab && { ...tab, to: `${linkTo(shapes.segment)}/${tab.path}` },
      item: notNew(group ? group.group : shapes.item),
      group: !!group,
      itemMark: group ? "group" : tab?.itemMark,
    };
  }
  const segment = notNew(knowledge?.segment);
  if (knowledge && segment) {
    const origin = knowledge.origin as Origin;
    const tab = findTab(knowledgeTabs, knowledge.tab);
    const linkTo = (segment: string) => classPath(origin, segment);
    return {
      segment,
      origin,
      linkTo,
      kind: "class",
      tab: tab && { ...tab, to: `${linkTo(segment)}/${tab.path}` },
      item: notNew(knowledge.item),
      itemMark: tab?.itemMark,
    };
  }
  return undefined;
}

// Where you are, always read the same way: the graph you have open, then the trail down to the
// page inside it, then what is open on the page. What the trail is made of is the only difference
// between a data model and a data graph - the classes above a shape in the sidebar's tree, or a
// resource's place in the hierarchy - so every page builds one list, from one component.
export function Breadcrumb() {
  const selection = useSelection();
  // A resource of a data graph, a concept say.
  const resource = notNew(useMatch("/data/:resource/*")?.params.resource);
  const about = useMatch("/about/:topic?");
  return (
    <Localized id="breadcrumb" attrs={{ "aria-label": true }}>
      <nav className="st-breadcrumb">
        <ol>
          <GraphCrumb />
          {about ? (
            <AboutCrumbs topic={about.params.topic} />
          ) : resource ? (
            <ResourceCrumbs resource={resource} />
          ) : selection ? (
            /* Keyed by page, not only by subject: a class that is a shape too has the same segment
               on both, and switching between them must show the flat crumbs while the trail loads,
               instead of keeping the previous page on screen. */
            <Suspense
              key={`${selection.linkTo(selection.segment)}`}
              fallback={<Crumbs selection={selection} />}
            >
              <TreeTrail selection={selection} />
            </Suspense>
          ) : null}
        </ol>
      </nav>
    </Localized>
  );
}

// The page that explains a class the manager knows, below the list of them.
function AboutCrumbs({ topic: id }: { topic?: string }) {
  const topic = topicById(id);
  return (
    <>
      <li>
        <CrumbLink to={ABOUT_PATH}>
          <Localized id="about-title" />
        </CrumbLink>
      </li>
      {topic && (
        <li>
          <CrumbLink to={aboutPath(topic.id)}>
            <Localized id={topicTitle(topic)} />
          </CrumbLink>
        </li>
      )}
    </>
  );
}

// The graph itself, at the head of every trail: by its own label, or the word for a graph when it
// declares none. It leads to the start page, the graph's own, as the app path above leads to the
// dataset's graphs.
function GraphCrumb() {
  const { dataModelIRI } = useDataModel();
  const termLabel = useTermLabel();
  const { l10n } = useLocalization();
  return (
    <Crumb
      term={dataModelIRI}
      to={NAMED_GRAPH_PATH}
      label={termLabel(dataModelIRI, l10n.getString("named-graph"))}
    />
  );
}

// A resource of a data graph: its place in the hierarchy, then the resource, under the graph's own
// crumb. The resource alone while the hierarchy loads, so the trail only grows.
function ResourceCrumbs({ resource }: { resource: string }) {
  const dataModel = useDataModel();
  const term = segmentToTerm(resource, dataModel);
  if (!term) return null;
  // Written anew: the URL's segment arrives decoded, so the slashes of a whole IRI would be the path's.
  const to = resourcePath(termToSegment(term, dataModel));
  return (
    <Suspense fallback={<Crumb term={term} to={to} />}>
      <ResourceTrail term={term} to={to} />
    </Suspense>
  );
}

// No hierarchy, no ancestors: one shared promise, so a render never suspends anew on an empty path.
const noAncestors: Promise<never[]> = Promise.resolve([]);

// A resource of a data graph, such as a concept, under the graph's own crumb: the path to it in the
// graph's hierarchy, when its shapes graphs describe one and it sits below a root, then the
// resource itself, labelled as its row in the tree is.
function ResourceTrail({ term, to }: { term: Resource; to: string }) {
  const dataModel = useDataModel();
  const hierarchy = useHierarchy();
  const ancestors = useCached(
    hierarchy ? ancestorsOf(dataModel.store, hierarchy, term) : noAncestors,
  );
  return (
    <>
      {ancestors.map((ancestor) => {
        const to = resourcePath(termToSegment(ancestor, dataModel));
        return (
          <ResourceLabel key={to} term={ancestor}>
            {(label) => <Crumb term={ancestor} to={to} label={label} />}
          </ResourceLabel>
        );
      })}
      <ResourceLabel term={term}>
        {(label) => <Crumb term={term} to={to} label={label} />}
      </ResourceLabel>
    </>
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
      {selection.tab && <TabCrumbs selection={selection} />}
    </>
  );
}

// A crumb that leads to its page, or says it is the one that is open: the last crumb is still a link
// from a page below it, such as its edit form.
function CrumbLink({ to, title, children }: { to: string; title?: string; children: ReactNode }) {
  const { pathname } = useLocation();
  if (useResolvedPath(to).pathname === pathname) {
    return (
      <span title={title} aria-current="page">
        {children}
      </span>
    );
  }
  return (
    <Link to={to} title={title}>
      {children}
    </Link>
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
        <CrumbLink to={to} title={termTitle(term, dataModel)}>
          {text}
        </CrumbLink>
      ) : (
        <span title={termTitle(term, dataModel)}>{text}</span>
      )}
    </li>
  );
}

function TabCrumbs({ selection }: { selection: Selection }) {
  const dataModel = useDataModel();
  const itemLabel = useItemLabel(selection.tab?.listTab);
  const tabPath = selection.tab!.to;
  const item = selection.item ? segmentToTerm(selection.item, dataModel) : undefined;
  const termLabel = useTermLabel();

  return (
    <>
      <li>
        <CrumbLink to={tabPath}>
          <Localized id={selection.tab!.label} />
        </CrumbLink>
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
