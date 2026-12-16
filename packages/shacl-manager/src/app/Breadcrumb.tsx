import { Localized } from "@fluent/react";
import { Suspense } from "react";
import { Link, useMatch } from "react-router";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import type { Resource } from "../data-model/rdf.ts";
import { segmentToTerm, termToSegment } from "../data-model/segments.ts";
import { useCached } from "../data-model/storeCache.ts";
import { findTrail, type Sections, type TreeNode } from "../data-model/tree.ts";
import { classSections } from "../owl/useClassTree.ts";
import { findListTab, type ListTab } from "../shacl/listTabs.ts";
import { GROUP, useItemLabel } from "../shacl/subjectPages.tsx";
import { shapeSections } from "../shacl/useShapeTree.ts";
import { DATA_MODEL_PATH } from "./DataModelPage.tsx";
import { NEW } from "./edit/routes.ts";
import {
  classPath,
  originPath,
  origins,
  perspectives,
  subjectPath,
  type Origin,
  type SubjectKind,
} from "./paths.ts";
import { FilterLink, originFilters, perspectiveFilters } from "./sidebarFilters.tsx";
import { termTitle, useTermLabel } from "./termLabel.ts";

type Selection = {
  segment: string;
  origin: Origin;
  linkTo: (segment: string) => string;
  // The sidebar tree it sits in, for its trail of ancestors; without one the crumb stays flat.
  sections?: (dataModel: DataModel, origin: Origin) => Promise<Sections>;
  // The open tab (its label a message id), and the item open in it.
  tab?: { path: string; label: string; listTab?: ListTab };
  item?: string;
  // The item is a group of the shape's properties, not a property.
  group?: boolean;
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
      sections: kind === "shape" ? shapeSections : undefined,
      tab: listTab && { path: shapes.tab!, label: listTab.label, listTab },
      item: notNew(group ? group.group : shapes.item),
      group: !!group,
    };
  }
  const segment = notNew(knowledge?.segment);
  if (knowledge && segment) {
    const origin = knowledge.origin as Origin;
    return {
      segment,
      origin,
      linkTo: (segment) => classPath(origin, segment),
      sections: classSections,
      tab:
        knowledge.tab === "properties"
          ? { path: "properties", label: "tab-properties" }
          : undefined,
      item: notNew(knowledge.item),
    };
  }
  return undefined;
}

export function Breadcrumb() {
  const params = useMatch("/:perspective/:origin/*")?.params;
  const dataModelPage = useMatch(`${DATA_MODEL_PATH}/*`);
  const start = useMatch("/");
  // A perspective's own page (VocabularyOverview), above its origins.
  const overview = useMatch("/:perspective")?.params;
  const selection = useSelection();
  if (dataModelPage || start) return <DataModelBreadcrumb details={!!dataModelPage} />;
  const perspective = perspectives.find(
    (tab) => tab.path === (params?.perspective ?? overview?.perspective),
  );
  const origin = origins.find((tab) => tab.path === params?.origin);
  if (!perspective) return null;
  if (!origin) {
    return (
      <Localized id="breadcrumb" attrs={{ "aria-label": true }}>
        <nav className="st-breadcrumb">
          <ol>
            <li className="st-breadcrumb__perspective">
              <FilterLink
                to={`/${perspective.path}`}
                filters={perspectiveFilters[perspective.path]}
              >
                <Localized id={perspective.label} />
              </FilterLink>
            </li>
          </ol>
        </nav>
      </Localized>
    );
  }
  const home = originPath(perspective.path, origin.path);

  return (
    <Localized id="breadcrumb" attrs={{ "aria-label": true }}>
      <nav className="st-breadcrumb">
        <ol>
          <li className="st-breadcrumb__perspective">
            <FilterLink to={`/${perspective.path}`} filters={perspectiveFilters[perspective.path]}>
              <Localized id={perspective.label} />
            </FilterLink>
          </li>
          <li>
            <FilterLink to={home} filters={originFilters(perspective.path, origin.path)}>
              <Localized id={origin.label} />
            </FilterLink>
          </li>
          {selection && (
            // Keyed by page, not only by subject: a class that is a shape too has the same segment on
            // both, and switching between them must show the flat crumbs while the trail loads,
            // instead of keeping the previous page on screen.
            <Suspense
              key={`${home} ${selection.segment}`}
              fallback={<Crumbs selection={selection} />}
            >
              <Trail selection={selection} />
            </Suspense>
          )}
        </ol>
      </nav>
    </Localized>
  );
}

// The start page, the data model's overview: Data model. Its own page (`details`), which is in no
// perspective either: Data model / its name.
function DataModelBreadcrumb({ details }: { details: boolean }) {
  const { dataModelIRI } = useDataModel();
  return (
    <Localized id="breadcrumb" attrs={{ "aria-label": true }}>
      <nav className="st-breadcrumb">
        <ol>
          <li>
            <Link to="/">
              <Localized id="data-model" />
            </Link>
          </li>
          {details && <Crumb term={dataModelIRI} to={DATA_MODEL_PATH} />}
        </ol>
      </nav>
    </Localized>
  );
}

function Trail({ selection }: { selection: Selection }) {
  const dataModel = useDataModel();
  if (!selection.sections) return <Crumbs selection={selection} />;
  return (
    <TreeTrail selection={selection} sections={selection.sections(dataModel, selection.origin)} />
  );
}

function TreeTrail({
  selection,
  sections: loading,
}: {
  selection: Selection;
  sections: Promise<Sections>;
}) {
  const dataModel = useDataModel();
  const sections = useCached(loading);
  const selected = segmentToTerm(selection.segment, dataModel);
  // The URL segment arrives decoded, so compare by term, and a blank node by its content id.
  const isTarget = (node: TreeNode) =>
    !!selected &&
    node.term.termType === selected.termType &&
    (selected.termType === "NamedNode"
      ? node.term.value === selected.value
      : termToSegment(node.term, dataModel) === termToSegment(selected, dataModel));
  const trail = findTrail(sections.hierarchy, isTarget);
  return <Crumbs trail={trail?.map((node) => node.term)} selection={selection} />;
}

function Crumbs({ trail = [], selection }: { trail?: Resource[]; selection: Selection }) {
  const dataModel = useDataModel();
  const self = segmentToTerm(selection.segment, dataModel);
  const crumbs = trail.length ? trail : self ? [self] : [];

  return (
    <>
      {crumbs.map((term, index) => (
        <Crumb key={index} term={term} to={selection.linkTo(termToSegment(term, dataModel))} />
      ))}
      {self && selection.tab && <TabCrumbs self={self} selection={selection} />}
    </>
  );
}

function Crumb({ term, to, label }: { term: Resource; to: string; label?: string }) {
  const dataModel = useDataModel();
  const termLabel = useTermLabel();
  return (
    <li>
      <Link to={to} title={termTitle(term, dataModel)}>
        {label ?? termLabel(term)}
      </Link>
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
        />
      )}
    </>
  );
}
