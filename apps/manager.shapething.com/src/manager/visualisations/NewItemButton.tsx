import { sh } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { useMatch } from "react-router";
import { CreateButton } from "../app/edit/CreateButton.tsx";
import { useTermParam } from "../app/useTermParam.ts";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { factory, type Resource } from "../data-model/rdf.ts";
import { termToSegment } from "../data-model/segments.ts";
import { calendar } from "./calendarData.ts";
import { barChart } from "./chartData.ts";
import { isFolder, isPartOf } from "./folders.ts";
import { matrix } from "./matrixData.ts";
import { table } from "./tableData.ts";
import { timeSeries } from "./timeSeriesData.ts";
import { NEW_RESOURCE_PATH, resourcePath } from "../hierarchy/ResourcePage.tsx";
import { st } from "../hierarchy/roles.ts";

// The folder an open page is in: the folder itself, or the one its query or chart is in.
const folderOf = ({ store }: DataModel, open: Resource): Resource | undefined =>
  isFolder(store, open)
    ? open
    : (store.getQuads(open, isPartOf)[0]?.object as Resource | undefined);

// A new folder, query or chart, in the folder that is open.
export function NewItemButton({ shapesGraph }: { shapesGraph: RdfStore }) {
  const dataModel = useDataModel();
  const { dataModelIRI } = dataModel;
  // The form has a URL of its own, which says the folder: it is kept over a reload.
  const creating = useMatch(`${NEW_RESOURCE_PATH}/*`) !== null;
  const open = useTermParam("resource");
  const inUrl = useTermParam("folder");
  const folder = creating ? inUrl : open && folderOf(dataModel, open);
  const pathOf = (kind: string) =>
    [NEW_RESOURCE_PATH, kind, ...(folder ? [termToSegment(folder, dataModel)] : [])].join("/");

  const inFolder = (node: Resource) =>
    folder ? [factory.quad(node, isPartOf, folder, dataModelIRI)] : [];
  const shared = { shapesGraph, back: "/", to: resourcePath };
  return (
    <CreateButton
      types={[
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
          links: inFolder,
        },
        {
          ...shared,
          label: "new-time-series",
          name: "kind-time-series",
          description: "new-time-series-description",
          kind: "time-series",
          type: timeSeries,
          path: pathOf("time-series"),
          links: inFolder,
        },
        {
          ...shared,
          label: "new-matrix",
          name: "kind-matrix",
          description: "new-matrix-description",
          kind: "matrix",
          type: matrix,
          path: pathOf("matrix"),
          links: inFolder,
        },
        {
          ...shared,
          label: "new-calendar",
          name: "kind-calendar",
          description: "new-calendar-description",
          kind: "calendar",
          type: calendar,
          path: pathOf("calendar"),
          links: inFolder,
        },
        {
          ...shared,
          label: "new-table",
          name: "kind-table",
          description: "new-table-description",
          kind: "table",
          type: table,
          path: pathOf("table"),
          links: inFolder,
        },
      ]}
    />
  );
}
