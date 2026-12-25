import { useLocalization } from "@fluent/react";
import { ShaclRenderer } from "@shapething/shacl-renderer";
import { use, useMemo } from "react";
import { useRendererSettings } from "../app/rendererProps.ts";
import { LanguagesContext } from "../app/termLabel.ts";
import type { Resource } from "../data-model/rdf.ts";
import { ChartFrame } from "./ChartFrame.tsx";
import { headingOf, useTermLinks } from "./resultTerms.tsx";
import type { QueryResult } from "./runQuery.ts";
import {
  rowShape,
  tableColumns,
  tableData,
  type TableColumns,
  type TableData,
} from "./tableData.ts";
import { useSeries } from "./useSeries.tsx";
import "./table.css";

const nodeShapes = [rowShape];

// A table on its page: the columns that are chosen of what its query finds.
export function Table({ term }: { term: Resource }) {
  const { l10n } = useLocalization();
  const languages = use(LanguagesContext);
  const { enabled, running, again, drawn, problems, textOf } = useSeries(
    term,
    (result, _columns, _textOf, shown) => tableColumns(result, shown, languages),
  );
  const [found] = drawn;
  const result = found?.result;
  const key = JSON.stringify(found?.data);
  const subject = l10n.getString("column-subject");
  // The same graphs for the same result: the renderer starts over for other ones.
  const data = useMemo(
    () =>
      result &&
      tableData(result, JSON.parse(key) as TableColumns, textOf, (column) =>
        headingOf(column, subject),
      ),
    [result, key, textOf, subject],
  );
  if (!enabled) return null;
  return (
    <ChartFrame running={running} again={again} problems={problems}>
      {data && <Rows data={data} describe={result!.describe} />}
    </ChartFrame>
  );
}

// The renderer's own table, with its viewers, sorting and pages.
function Rows({
  data: { shapes, rows, things },
  describe,
}: {
  data: TableData;
  describe: QueryResult["describe"];
}) {
  const settings = useRendererSettings();
  const resolveLink = useTermLinks(things, describe);
  return (
    <div className="st-chart__table">
      <ShaclRenderer
        {...settings}
        mode="table"
        shapesGraph={shapes}
        nodeShapes={nodeShapes}
        dataGraph={rows}
        resolveLink={resolveLink}
        // What the query finds, in whichever language that is.
        languageMode="individual"
      />
    </div>
  );
}
