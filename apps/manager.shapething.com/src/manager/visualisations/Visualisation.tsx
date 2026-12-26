import type { NamedNode } from "@rdfjs/types";
import { rdf } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import type { ComponentType } from "react";
import type { Resource } from "../data-model/rdf.ts";
import { BarChart } from "./BarChart.tsx";
import { Calendar } from "./Calendar.tsx";
import { calendar } from "./calendarData.ts";
import { barChart } from "./chartData.ts";
import { Gallery } from "./Gallery.tsx";
import { gallery } from "./galleryData.ts";
import { PlacesMap } from "./Map.tsx";
import { map } from "./mapData.ts";
import { Matrix } from "./Matrix.tsx";
import { matrix } from "./matrixData.ts";
import { Network } from "./Network.tsx";
import { network } from "./networkData.ts";
import { Table } from "./Table.tsx";
import { table } from "./tableData.ts";
import { Timeline } from "./Timeline.tsx";
import { timeline } from "./timelineData.ts";
import { TimeSeries } from "./TimeSeries.tsx";
import { timeSeries } from "./timeSeriesData.ts";

const kinds: [NamedNode, ComponentType<{ term: Resource }>][] = [
  [barChart, BarChart],
  [timeSeries, TimeSeries],
  [matrix, Matrix],
  [calendar, Calendar],
  [timeline, Timeline],
  [map, PlacesMap],
  [gallery, Gallery],
  [network, Network],
  [table, Table],
];

// Draws a visualisation, by what `store` says it is: nothing for anything else.
export function Visualisation({ term, store }: { term: Resource; store: RdfStore }) {
  const Kind = kinds.find(([type]) => store.countQuads(term, rdf("type"), type, null) > 0)?.[1];
  return Kind && <Kind key={term.value} term={term} />;
}
