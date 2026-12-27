import { sh } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { useMatch, useSearchParams } from "react-router";
import { CreateDialogs, NewButton, type Creatable } from "../app/edit/CreateButton.tsx";
import { useTermParam } from "../app/useTermParam.ts";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { factory, type Resource } from "../data-model/rdf.ts";
import { termToSegment } from "../data-model/segments.ts";
import { calendar } from "./calendarData.ts";
import { barChart } from "./chartData.ts";
import { isFolder, isPartOf } from "./folders.ts";
import { gallery } from "./galleryData.ts";
import { map } from "./mapData.ts";
import { matrix } from "./matrixData.ts";
import { network } from "./networkData.ts";
import { QUERY_PARAM } from "./saveQuery.ts";
import { table } from "./tableData.ts";
import { timeline } from "./timelineData.ts";
import { timeSeries } from "./timeSeriesData.ts";
import { NEW_RESOURCE_PATH, resourcePath } from "../app/paths.ts";
import { st } from "../hierarchy/roles.ts";

// The folder an open page is in: the folder itself, or the one its query or chart is in.
const folderOf = ({ store }: DataModel, open: Resource): Resource | undefined =>
  isFolder(store, open)
    ? open
    : (store.getQuads(open, isPartOf)[0]?.object as Resource | undefined);

// What can be made in `folder`, or in none.
function itemTypes(
  dataModel: DataModel,
  shapesGraph: RdfStore,
  folder: Resource | undefined,
  // What is drawn of it, when it is made of a query (saveQuery.ts).
  query?: Resource,
): Creatable[] {
  const { dataModelIRI } = dataModel;
  const pathOf = (kind: string) =>
    [NEW_RESOURCE_PATH, kind, ...(folder ? [termToSegment(folder, dataModel)] : [])].join("/");

  const inFolder = (node: Resource) =>
    folder ? [factory.quad(node, isPartOf, folder, dataModelIRI)] : [];
  const drawn = (node: Resource) => {
    if (!query) return inFolder(node);
    const series = factory.blankNode();
    return [
      ...inFolder(node),
      factory.quad(node, st("series"), series, dataModelIRI),
      factory.quad(series, st("query"), query, dataModelIRI),
    ];
  };
  const shared = { shapesGraph, back: "/", to: resourcePath };
  return [
    {
      ...shared,
      label: "new-folder",
      name: "kind-folder",
      description: "new-folder-description",
      kind: "folder",
      type: st("Folder"),
      path: pathOf("folder"),
      links: inFolder,
    },
    {
      ...shared,
      label: "new-query",
      name: "kind-query",
      description: "new-query-description",
      kind: "query",
      type: st("Query"),
      path: pathOf("query"),
      // The prefixes declared on the graph's own page.
      links: (node) => [
        ...inFolder(node),
        factory.quad(node, sh("prefixes"), dataModelIRI, dataModelIRI),
      ],
    },
    {
      ...shared,
      label: "new-bar-chart",
      name: "kind-bar-chart",
      description: "new-bar-chart-description",
      kind: "chart",
      type: barChart,
      path: pathOf("chart"),
      links: drawn,
    },
    {
      ...shared,
      label: "new-time-series",
      name: "kind-time-series",
      description: "new-time-series-description",
      kind: "time-series",
      type: timeSeries,
      path: pathOf("time-series"),
      links: drawn,
    },
    {
      ...shared,
      label: "new-matrix",
      name: "kind-matrix",
      description: "new-matrix-description",
      kind: "matrix",
      type: matrix,
      path: pathOf("matrix"),
      links: drawn,
    },
    {
      ...shared,
      label: "new-calendar",
      name: "kind-calendar",
      description: "new-calendar-description",
      kind: "calendar",
      type: calendar,
      path: pathOf("calendar"),
      links: drawn,
    },
    {
      ...shared,
      label: "new-timeline",
      name: "kind-timeline",
      description: "new-timeline-description",
      kind: "timeline",
      type: timeline,
      path: pathOf("timeline"),
      links: drawn,
    },
    {
      ...shared,
      label: "new-map",
      name: "kind-map",
      description: "new-map-description",
      kind: "map",
      type: map,
      path: pathOf("map"),
      links: drawn,
    },
    {
      ...shared,
      label: "new-gallery",
      name: "kind-gallery",
      description: "new-gallery-description",
      kind: "gallery",
      type: gallery,
      path: pathOf("gallery"),
      links: drawn,
    },
    {
      ...shared,
      label: "new-network",
      name: "kind-network",
      description: "new-network-description",
      kind: "network",
      type: network,
      path: pathOf("network"),
      links: drawn,
    },
    {
      ...shared,
      label: "new-table",
      name: "kind-table",
      description: "new-table-description",
      kind: "table",
      type: table,
      path: pathOf("table"),
      links: drawn,
    },
  ];
}

// The folder that is open, or that something is being made in: the form has a URL of its own, which
// says the folder, so it is kept over a reload.
function useOpenFolder(): Resource | undefined {
  const dataModel = useDataModel();
  const creating = useMatch(`${NEW_RESOURCE_PATH}/*`) !== null;
  const open = useTermParam("resource");
  const inUrl = useTermParam("folder");
  return creating ? inUrl : open && folderOf(dataModel, open);
}

// A new folder, query or chart, in the folder that is open. Its forms are NewItemDialogs.
export function NewItemButton({ shapesGraph }: { shapesGraph: RdfStore }) {
  return <NewButton types={itemTypes(useDataModel(), shapesGraph, useOpenFolder())} />;
}

// The forms of every NewItemButton, once: in the sidebar, which stays while pages come and go.
export function NewItemDialogs({ shapesGraph }: { shapesGraph: RdfStore }) {
  const [params] = useSearchParams();
  const query = params.get(QUERY_PARAM);
  return (
    <CreateDialogs
      types={itemTypes(
        useDataModel(),
        shapesGraph,
        useOpenFolder(),
        query ? factory.namedNode(query) : undefined,
      )}
    />
  );
}
