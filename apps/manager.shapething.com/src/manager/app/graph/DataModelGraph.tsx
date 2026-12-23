import { Localized, useLocalization } from "@fluent/react";
import { startTransition, use, useState } from "react";
import { useLocation } from "react-router";
import { useCommit, useDataModel } from "../../data-model/dataModelContext.ts";
import { graphPosition, setGraphPosition } from "../../data-model/editGraphs.ts";
import type { Resource } from "../../data-model/rdf.ts";
import { termKey } from "../../data-model/rdf.ts";
import { termToSegment } from "../../data-model/segments.ts";
import { useCached } from "../../data-model/storeCache.ts";
import type { TreeNode } from "../../data-model/tree.ts";
import { markOf, ownLabel } from "../navigation/navigation.ts";
import { termTitle, useTermLabel } from "../termLabel.ts";
import { buildGraphModel, type Attribute, type GraphEdge } from "./graphModel.ts";
import {
  graphAnonymousSuperClasses,
  graphOperands,
  graphPropertyTargets,
  graphRelations,
} from "./graphRelations.ts";
import { layoutGraph, type Point } from "./layout.ts";
import {
  GraphView,
  fit,
  fonts,
  measure,
  HEADER,
  ICON,
  LABEL_LINE,
  LABEL_PAD,
  PAD_X,
  ROW,
  ROWS_PAD,
  type Box,
  type EdgeLabel,
  type Row,
  type ViewNode,
} from "./GraphView.tsx";

// The width a node's box stays within, and how many of its properties it lists before "n more".
const MAX_ROWS = 8;
const MIN_WIDTH = 96;
const MAX_WIDTH = 260;

type LinkProps = {
  linkTo: (segment: string, node: TreeNode) => string;
  alsoActiveAt?: (segment: string, node: TreeNode) => string | undefined;
};

const edgeKindLabels = {
  subClassOf: "graph-subclass-of",
  targetClass: "graph-targets",
  operand: "graph-operand",
  // The properties and which end of them: the first line of the tooltip.
  targetSubjectsOf: "graph-targets",
  targetObjectsOf: "graph-targets",
  targetSubjectsAndObjectsOf: "graph-targets",
} as const;

// What a target line says on it: which end of the property.
const targetLabels = {
  targetSubjectsOf: "graph-subjects-of",
  targetObjectsOf: "graph-objects-of",
  targetSubjectsAndObjectsOf: "graph-subjects-and-objects-of",
} as const;

// A tree node as the graph draws it (GraphView).
const viewNode = (node: TreeNode): ViewNode => ({
  term: node.term,
  kind: node.kind ?? "class",
  ...(node.alsoShape && { alsoShape: true }),
  ...(node.origin !== "managed" && { imported: true }),
  ...(node.context && { context: true }),
  ...(node.inert && { inert: true }),
  movable: node.term.termType === "NamedNode",
});

// The classes and shapes the sidebar's filters leave, as boxes and lines.
// propertyTargets: a line from a shape with sh:targetSubjectsOf / sh:targetObjectsOf to the class
// that implies (the properties' domain or range); only when knowledge and shapes are both shown.
export function DataModelGraph({
  trees,
  allTrees,
  propertyTargets: showTargets,
  moving = false,
  ...links
}: {
  trees: TreeNode[][];
  // The trees without the sidebar's filters: the graph is laid out from these, so every box keeps
  // its place whatever the filters leave of it, and a moved box's position means the same in all.
  allTrees: TreeNode[][];
  propertyTargets?: boolean;
  // The panel it is in is growing or shrinking: the graph holds still, and only moves to the active
  // node once that is done.
  moving?: boolean;
} & LinkProps) {
  const dataModel = useDataModel();
  const commit = useCommit();
  const { pathname } = useLocation();
  const relations = useCached(graphRelations(dataModel));
  const termLabel = useTermLabel();
  const { l10n } = useLocalization();
  const extras = {
    operands: graphOperands(dataModel),
    anonymousSuperClasses: graphAnonymousSuperClasses(dataModel),
  };
  // What the filters leave, drawn; and everything, laid out.
  const model = buildGraphModel(trees, relations, {
    ...extras,
    propertyTargets: showTargets ? graphPropertyTargets(dataModel) : [],
  });
  const fullModel = buildGraphModel(allTrees, relations, {
    ...extras,
    propertyTargets: graphPropertyTargets(dataModel),
  });
  const font = fonts();
  // The boxes whose long list of properties is opened.
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  // In a transition: the graph stays as it is, rather than show it is loading, until the new
  // layout is there.
  const toggleOpened = (key: string) =>
    startTransition(() =>
      setOpened((current) => {
        const next = new Set(current);
        if (!next.delete(key)) next.add(key);
        return next;
      }),
    );

  const valueOf = (attribute: Attribute) => {
    const value = attribute.target ?? attribute.datatype;
    return value && termLabel(value);
  };
  // The original tree node of each box, for the link its row goes to (linkTo).
  const treeNodes = new Map<string, TreeNode>();
  const allBoxes = new Map<string, Box>();
  for (const graphNode of fullModel.nodes) {
    const { node } = graphNode;
    const mark = markOf(node.term, node, dataModel);
    const attributes = [...graphNode.attributes].sort((a, b) =>
      termLabel(a.property).localeCompare(termLabel(b.property)),
    );
    const long = attributes.length > MAX_ROWS;
    const open = long && opened.has(graphNode.key);
    const shown = long && !open ? attributes.slice(0, MAX_ROWS - 1) : attributes;
    const markWidth = mark ? measure(mark.label, font.mark) + 10 : 0;
    const rowWidth = (row: Row) =>
      measure(row.property, font.row) + (row.value ? measure(` ${row.value}`, font.row) : 0);
    const rows = shown.map((attribute): Row => {
      const value = valueOf(attribute);
      return {
        property: termLabel(attribute.property),
        ...(value && { value }),
        title: [termTitle(attribute.property, dataModel), value].filter(Boolean).join(" → "),
      };
    });
    const more = long ? attributes.length - (MAX_ROWS - 1) : 0;
    const titleText = termLabel(node.term);
    const contentWidth = Math.max(
      ICON + measure(titleText, font.title) + markWidth + 6,
      ...rows.map(rowWidth),
    );
    const width = Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, contentWidth + 2 * PAD_X)));
    const inner = width - 2 * PAD_X;
    const rowCount = rows.length + (more ? 1 : 0);
    treeNodes.set(termKey(node.term), node);
    allBoxes.set(graphNode.key, {
      key: graphNode.key,
      node: viewNode(node),
      width,
      height: HEADER + (rowCount ? rowCount * ROW + ROWS_PAD * 2 : 0),
      title: fit(titleText, font.title, inner - ICON - markWidth - 4),
      ...(mark && {
        mark: { label: mark.label, title: mark.title, own: node.origin === "managed" },
      }),
      rows: rows.map((row) => {
        const property = fit(row.property, font.row, inner);
        const rest = inner - measure(property, font.row);
        return {
          ...row,
          property,
          ...(row.value && { value: fit(` ${row.value}`, font.row, rest) }),
        };
      }),
      more,
      opened: open,
      tooltip: [titleText, termTitle(node.term, dataModel)].join("\n"),
    });
  }

  const labels = new Map<string, EdgeLabel>();
  for (const edge of fullModel.edges) {
    // A target line says which end of the property: its subjects or its objects.
    // A property line has no label: its box lists the properties by name, the line only connects.
    if (edge.kind === "property") continue;
    const names = [...edge.forward, ...edge.backward].map((property) => termLabel(property));
    if (!names.length) continue;
    // A target line says which end of its properties, over two lines: "subjects of" above
    // "has broader +7".
    const side = targetLabels[edge.kind as keyof typeof targetLabels];
    const lines = [
      ...(side ? [l10n.getString(side)] : []),
      fit(names[0]!, font.label, 120) + (names.length > 1 ? ` +${names.length - 1}` : ""),
    ];
    labels.set(edge.key, {
      key: edge.key,
      text: lines.join(" "),
      lines,
      width: Math.ceil(Math.max(...lines.map((line) => measure(line, font.label)))) + 8,
      height: lines.length * LABEL_LINE + 2 * LABEL_PAD,
    });
  }

  if (!model.nodes.length) {
    return (
      <p>
        <Localized id="sidebar-no-match" />
      </p>
    );
  }

  const layout = use(layoutGraph([...allBoxes.values()], fullModel.edges, labels));
  // The boxes the filters leave, as laid out with all of them; as the filtered trees have them (a
  // class only there for its subclasses is context).
  const boxes = new Map<string, Box>();
  for (const graphNode of model.nodes) {
    const box = allBoxes.get(graphNode.key);
    if (box) boxes.set(graphNode.key, { ...box, node: viewNode(graphNode.node) });
  }
  // Where the user moved boxes to, saved on their nodes. A blank node has no lasting identity to
  // save it on: it stays where the layout puts it.
  const saved = new Map<string, Point>();
  for (const box of boxes.values()) {
    const { term } = box.node;
    const at = term.termType === "NamedNode" ? graphPosition(dataModel, term) : undefined;
    if (at) saved.set(box.key, at);
  }
  const move = (key: string, at: Point | undefined) =>
    commit(setGraphPosition(dataModel, boxes.get(key)!.node.term, at));
  const edgeTitle = (edge: GraphEdge) => {
    const name = (key: string) => termLabel(boxes.get(key)!.node.term);
    const list = (properties: Resource[]) => properties.map((p) => termLabel(p)).join(", ");
    return [
      edge.forward.length && `${name(edge.from)} → ${name(edge.to)}: ${list(edge.forward)}`,
      edge.backward.length && `${name(edge.to)} → ${name(edge.from)}: ${list(edge.backward)}`,
      edge.kind !== "property" &&
        `${name(edge.from)} ${l10n.getString(edgeKindLabels[edge.kind as keyof typeof edgeKindLabels])} ${name(edge.to)}`,
    ]
      .filter(Boolean)
      .join("\n");
  };
  // The links a box opens, by the original tree node behind it.
  const nodeOf = (node: ViewNode) => treeNodes.get(termKey(node.term))!;
  const segmentOf = (node: ViewNode) => termToSegment(node.term, dataModel);

  return (
    <GraphView
      baseLayout={layout}
      saved={saved}
      onMove={move}
      boxes={boxes}
      edges={model.edges}
      labels={labels}
      edgeTitle={edgeTitle}
      onToggleOpened={toggleOpened}
      moving={moving}
      href={(node) => links.linkTo(segmentOf(node), nodeOf(node))}
      alsoActiveAt={
        links.alsoActiveAt && ((node) => links.alsoActiveAt!(segmentOf(node), nodeOf(node)))
      }
      pathname={pathname}
      exportName={ownLabel(dataModel) ?? "data-model"}
    />
  );
}
