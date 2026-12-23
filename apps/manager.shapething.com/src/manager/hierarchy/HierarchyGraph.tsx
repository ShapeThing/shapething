import { Localized } from "@fluent/react";
import { localName } from "@shapething/shacl-renderer";
import { use } from "react";
import { useLocation } from "react-router";
import { useCommit, useDataModel } from "../data-model/dataModelContext.ts";
import { graphPosition, setGraphPosition } from "../data-model/editGraphs.ts";
import { termKey, type Resource } from "../data-model/rdf.ts";
import { termToSegment } from "../data-model/segments.ts";
import { useCached } from "../data-model/storeCache.ts";
import { termTitle, useBestByLanguage, useTermLabel } from "../app/termLabel.ts";
import type { GraphEdge } from "../app/graph/graphModel.ts";
import {
  GraphView,
  fit,
  fonts,
  measure,
  HEADER,
  ICON,
  PAD_X,
  type Box,
} from "../app/graph/GraphView.tsx";
import { layoutGraph, type Point } from "../app/graph/layout.ts";
import { resourcePath } from "../app/paths.ts";
import { graphNodeLimit, graphOf } from "./queries.ts";
import type { Hierarchy } from "./roles.ts";

// A resource's box stays within the same width as a class's or shape's (DataModelGraph); its label
// is cut with an ellipsis where it is wider.
const MIN_WIDTH = 96;
const MAX_WIDTH = 260;

// The data graph's resources as a graph: the same hierarchy the tree shows, drawn with the graph
// view the data model's sidebar uses (GraphView). A box per resource, a line from a resource to the
// one above it (the role's parent path), so the roots are on top. What the filters above let
// through is what shows; what is left out still keeps the boxes' places (the index).
export function HierarchyGraph({
  hierarchy,
  filter,
  moving,
}: {
  hierarchy: Hierarchy;
  filter: string;
  moving: boolean;
}) {
  const dataModel = useDataModel();
  const commit = useCommit();
  const { pathname } = useLocation();
  const { store, dataModelIRI } = dataModel;
  const termLabel = useTermLabel();
  const bestByLanguage = useBestByLanguage();
  const font = fonts();
  const { index, details } = useCached(graphOf(store, hierarchy, filter));

  // A data graph with a great many resources (a thesaurus's tens of thousands) is not drawn: the
  // layout would freeze the page. The filters above narrow what the graph would show.
  if (index.nodes.size > graphNodeLimit) {
    return (
      <p className="st-manager__lens-empty">
        <Localized id="hierarchy-graph-too-many" vars={{ count: index.nodes.size }} />
      </p>
    );
  }

  const labelOf = (term: Resource) =>
    bestByLanguage(details.get(termKey(term))?.labels ?? [])?.value ??
    localName(term) ??
    term.value;

  // The classification a box shows as its mark, as a row shows it as a chip: the first value of the
  // hierarchy's shui:ClassificationRole, by the label of the value. Undefined without one.
  const classificationOf = (term: Resource) => {
    const labelled = (details.get(termKey(term))?.classifications ?? []).flatMap((entry) => {
      const label = bestByLanguage(entry.labels)?.value;
      return label ? [{ entry, label }] : [];
    });
    return labelled.sort((a, b) => a.label.localeCompare(b.label))[0];
  };

  const boxes = new Map<string, Box>();
  for (const [key, term] of index.nodes) {
    const classification = classificationOf(term);
    const titleText = labelOf(term);
    // The mark is cut to leave room for the label, so it never runs over it.
    const markLabel =
      classification && fit(classification.label, font.mark, MAX_WIDTH - 2 * PAD_X - ICON - 4);
    const markWidth = markLabel ? measure(markLabel, font.mark) + 10 : 0;
    const width = Math.round(
      Math.min(
        MAX_WIDTH,
        Math.max(ICON + measure(titleText, font.title) + markWidth + 6 + 2 * PAD_X, MIN_WIDTH),
      ),
    );
    const inner = width - 2 * PAD_X;
    boxes.set(key, {
      key,
      node: { term, kind: "resource", movable: term.termType === "NamedNode" },
      width,
      height: HEADER,
      title: fit(titleText, font.title, inner - ICON - markWidth - 4),
      ...(markLabel &&
        classification && {
          mark: { label: markLabel, title: classification.entry.term.value, own: false },
        }),
      rows: [],
      more: 0,
      opened: false,
      tooltip: termTitle(term, dataModel),
    });
  }

  if (!boxes.size) {
    return (
      <p>
        <Localized id="sidebar-no-match" />
      </p>
    );
  }

  // A line from a resource to the one above it, the way the data model graph draws rdfs:subClassOf:
  // the parent on top.
  const edges: GraphEdge[] = index.links.flatMap(({ node, above }) => {
    const from = termKey(node);
    const to = termKey(above);
    if (!boxes.has(from) || !boxes.has(to)) return [];
    return [
      {
        key: `subClassOf ${from} ${to}`,
        from,
        to,
        kind: "subClassOf" as const,
        forward: [],
        backward: [],
      },
    ];
  });

  const layout = use(layoutGraph([...boxes.values()], edges, new Map()));

  // Where the user moved boxes to, saved on their resources (st:graphX, st:graphY), as in the data
  // model graph. A blank node has no lasting identity to save it on.
  const saved = new Map<string, Point>();
  for (const box of boxes.values()) {
    const at = box.node.movable ? graphPosition(dataModel, box.node.term) : undefined;
    if (at) saved.set(box.key, at);
  }
  const move = (key: string, at: Point | undefined) =>
    commit(setGraphPosition(dataModel, boxes.get(key)!.node.term, at));

  const edgeTitle = (edge: GraphEdge) => {
    const name = (key: string) => labelOf(index.nodes.get(key)!);
    return `${name(edge.from)} → ${name(edge.to)}`;
  };

  return (
    <GraphView
      baseLayout={layout}
      saved={saved}
      onMove={move}
      boxes={boxes}
      edges={edges}
      labels={new Map()}
      edgeTitle={edgeTitle}
      onToggleOpened={() => {}}
      moving={moving}
      href={(node) => resourcePath(termToSegment(node.term, dataModel))}
      pathname={pathname}
      exportName={termLabel(dataModelIRI, "resources")}
    />
  );
}
