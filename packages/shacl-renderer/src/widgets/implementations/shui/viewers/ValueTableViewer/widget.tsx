import type { Term } from "@rdfjs/types";
import { useMemo } from "react";
import { sh } from "@/helpers/namespaces.ts";
import ResourceTable, { tableColumns } from "@/outputs/render/components/ResourceTable/index.tsx";
import { useDataGraphObjects } from "@/outputs/render/hooks/useDataGraphObjects.tsx";
import type { WidgetProps } from "@/widgets/types.ts";
import "./style.css";

/**
 * A property-wide viewer (see meta.ts's singleUnifiedWidget) rendering every value of the property
 * as one table - the property-level counterpart of table mode, on the same ResourceTable: rows are
 * the property's own values, columns come from all of its sh:node shapes' own sh:property lists
 * combined (ordered by sh:order), and each cell shows its values with their own viewers. A column
 * shape can declare `sh:values [ shnex:var "focusNode" ]` instead of a real path to show the
 * row's own value (e.g. its label).
 */
export default function ValueTableViewer({ shape }: WidgetProps) {
  const rows = useDataGraphObjects(shape);
  const nodeShapes = useMemo(() => shape.get(sh("node")) as Term[], [shape]);
  const columns = useMemo(
    () => tableColumns(nodeShapes, shape.shapesGraph),
    [nodeShapes, shape.shapesGraph],
  );
  const graphs = useMemo(
    () => ({
      shapesGraph: shape.shapesGraph,
      dataGraph: shape.dataGraph,
      scoresGraph: shape.scoresGraph,
      widgetRegistry: shape.widgetRegistry,
    }),
    [shape],
  );

  if (columns.length === 0) return null;

  // A table wider than the page scrolls on its own, as in table mode.
  return (
    <div className="st-value-table-viewer__scroller">
      <ResourceTable
        className="st-value-table-viewer"
        columns={columns}
        rows={rows}
        graphs={graphs}
      />
    </div>
  );
}
