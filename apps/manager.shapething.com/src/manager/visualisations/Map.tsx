import { ShaclRenderer } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { useEffect, useMemo, useState } from "react";
import { useRendererSettings } from "../app/rendererProps.ts";
import type { Resource } from "../data-model/rdf.ts";
import { ChartFrame, ChartProblem } from "./ChartFrame.tsx";
import {
  clusteredMapShape,
  mapColumns,
  mapData,
  mapNode,
  mapShape,
  mapShapes,
  readColors,
  type MapColumns,
  type MapData,
} from "./mapData.ts";
import { useTermLinks } from "./resultTerms.tsx";
import type { QueryResult } from "./runQuery.ts";
import { useSeries } from "./useSeries.tsx";
import "./map.css";

const nodeShapes = [mapShape];
const clusteredNodeShapes = [clusteredMapShape];

// A map on its page: a place for each row its query finds.
export function PlacesMap({ term }: { term: Resource }) {
  const { enabled, running, again, drawn, problems, textOf } = useSeries(term, mapColumns);
  const [found] = drawn;
  const result = found?.result;
  const colors = useColors(result, found?.data.colorColumn);
  const key = JSON.stringify(found?.data);
  // The same graph for the same result: the renderer starts over for another one.
  const data = useMemo(
    () => result && colors && mapData(result, JSON.parse(key) as MapColumns, textOf, colors),
    [result, key, textOf, colors],
  );
  if (!enabled) return null;
  const notes = [
    ["map-other-coordinates", data?.otherCoordinates],
    ["map-unread-colors", data?.unreadColors],
  ] as const;
  return (
    <ChartFrame
      running={running || (result !== undefined && !data)}
      again={again}
      problems={[
        ...problems,
        ...notes.flatMap(([id, count]) =>
          count ? [<ChartProblem key={id} id={id} vars={{ count }} isNote />] : [],
        ),
      ]}
    >
      {data && (
        <Places
          data={data}
          isClustered={found!.data.typeColumn !== undefined}
          describe={result!.describe}
        />
      )}
    </ChartFrame>
  );
}

// What the colours in a column are, once that is known.
function useColors(result: QueryResult | undefined, column: string | undefined) {
  const [read, setRead] = useState<{ result: QueryResult; column: string; colors: RdfStore }>();
  useEffect(() => {
    if (!result) return;
    let current = true;
    const name = column ?? "";
    readColors(result, name).then(
      (colors) => current && setRead({ result, column: name, colors }),
      (error: unknown) => console.warn("[manager] No colours for a map:", error),
    );
    return () => {
      current = false;
    };
  }, [result, column]);
  return read && read.result === result && read.column === (column ?? "") ? read.colors : undefined;
}

// The renderer's own map, st:MapViewer.
function Places({
  data: { places, things },
  isClustered,
  describe,
}: {
  data: MapData;
  isClustered: boolean;
  describe: QueryResult["describe"];
}) {
  const settings = useRendererSettings();
  const resolveLink = useTermLinks(things, describe);
  return (
    <div className="st-chart__map">
      <ShaclRenderer
        {...settings}
        mode="view"
        shapesGraph={mapShapes}
        nodeShapes={isClustered ? clusteredNodeShapes : nodeShapes}
        focusNode={mapNode}
        dataGraph={places}
        enableMissingShapesGeneration={false}
        resolveLink={resolveLink}
      />
    </div>
  );
}
