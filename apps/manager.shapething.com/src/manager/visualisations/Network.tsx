import { Localized } from "@fluent/react";
import { Suspense, use } from "react";
import type { GraphEdge } from "../app/graph/graphModel.ts";
import {
  fit,
  fonts,
  GraphView,
  HEADER,
  ICON,
  LABEL_LINE,
  LABEL_PAD,
  measure,
  PAD_X,
  type Box,
  type EdgeLabel,
} from "../app/graph/GraphView.tsx";
import { layoutGraph } from "../app/graph/layout.ts";
import { useTermLabel } from "../app/termLabel.ts";
import type { Resource } from "../data-model/rdf.ts";
import { st } from "../hierarchy/roles.ts";
import { ChartFrame } from "./ChartFrame.tsx";
import { networkData, type NetworkData, type NetworkLine } from "./networkData.ts";
import { useTermLinks } from "./resultTerms.tsx";
import type { QueryResult } from "./runQuery.ts";
import { useSeries } from "./useSeries.tsx";
import "./network.css";

const MIN_WIDTH = 64;
const MAX_WIDTH = 240;
const MAX_LABEL = 120;

// From left to right, as a line of text: the boxes are wide and low. More below each other than in a
// sidebar, and every line on its own, so it is clear which two things it is between.
const layoutOptions = {
  "elk.direction": "RIGHT",
  "elk.layered.mergeEdges": "false",
  "elk.layered.layering.coffmanGraham.layerBound": "12",
  "elk.spacing.nodeNode": "16",
};

// A network on its page: the things its query finds, with a line between those of one row.
export function Network({ term }: { term: Resource }) {
  const termLabel = useTermLabel();
  const { enabled, running, again, drawn, problems } = useSeries(term, networkData);
  if (!enabled) return null;
  const [found] = drawn;
  return (
    <ChartFrame running={running} again={again} problems={problems}>
      {found && found.data.nodes.length > 0 && (
        <Suspense
          fallback={
            <p>
              <Localized id="query-running" />
            </p>
          }
        >
          <Graph data={found.data} describe={found.result.describe} exportName={termLabel(term)} />
        </Suspense>
      )}
    </ChartFrame>
  );
}

// The graph view of the sidebars.
function Graph({
  data: { nodes, lines },
  describe,
  exportName,
}: {
  data: NetworkData;
  describe: QueryResult["describe"];
  exportName: string;
}) {
  const font = fonts();
  const resolveLink = useTermLinks(
    nodes.map(({ term }) => term),
    describe,
  );
  const texts = new Map(nodes.map(({ key, text }) => [key, text]));
  const boxes = new Map(
    nodes.map(({ key, term, text }): [string, Box] => {
      const content = ICON + measure(text, font.title) + 2 * PAD_X + 2;
      const width = Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, content)));
      const isThing = term.termType === "NamedNode";
      return [
        key,
        {
          key,
          node: { term: term as Resource, kind: "resource", inert: !isThing, movable: false },
          width,
          height: HEADER,
          title: fit(text, font.title, width - 2 * PAD_X - ICON),
          rows: [],
          more: 0,
          opened: false,
          tooltip: isThing ? `${text}\n${term.value}` : text,
        },
      ];
    }),
  );
  const byKey = new Map(lines.map((line) => [line.key, line]));
  const edges = lines.map(({ key, from, to, isBackward }): GraphEdge => ({
    key,
    from,
    to,
    kind: "link",
    forward: [],
    // Only that there are any, for its arrow.
    backward: isBackward ? [st("toColumn")] : [],
  }));
  const labels = new Map<string, EdgeLabel>();
  for (const { key, forward, backward } of lines) {
    const names = [...new Set([...forward, ...backward])];
    if (names.length === 0) continue;
    const text =
      fit(names[0]!, font.label, MAX_LABEL) + (names.length > 1 ? ` +${names.length - 1}` : "");
    labels.set(key, {
      key,
      text,
      lines: [text],
      width: Math.ceil(measure(text, font.label)) + 8,
      height: LABEL_LINE + 2 * LABEL_PAD,
    });
  }
  const said = ({ from, to, forward, backward, isForward, isBackward }: NetworkLine) => {
    const one = (a: string, b: string, names: Set<string>) =>
      `${texts.get(a)} → ${texts.get(b)}${names.size > 0 ? `: ${[...names].join(", ")}` : ""}`;
    return [
      ...(isForward ? [one(from, to, forward)] : []),
      ...(isBackward ? [one(to, from, backward)] : []),
    ];
  };

  const layout = use(layoutGraph([...boxes.values()], edges, labels, layoutOptions, "CENTER"));
  return (
    <div className="st-network">
      <GraphView
        // Starts over for another graph, which then is in view as a whole.
        key={JSON.stringify([...boxes.keys(), ...byKey.keys()])}
        baseLayout={layout}
        saved={new Map()}
        onMove={() => {}}
        boxes={boxes}
        edges={edges}
        labels={labels}
        edgeTitle={({ key }) => said(byKey.get(key)!).join("\n")}
        onToggleOpened={() => {}}
        linkOf={({ term: { value } }) => ({
          href: value,
          target: "_blank",
          rel: "noopener noreferrer",
          ...resolveLink(value),
        })}
        scrollsPage
        exportName={exportName}
      />
      {/* The same for who can't see it. */}
      <ul className="st-visually-hidden">
        {lines.flatMap((line) => said(line).map((text) => <li key={text}>{text}</li>))}
      </ul>
    </div>
  );
}
