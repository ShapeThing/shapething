import { Localized } from "@fluent/react";
import { ShaclRenderer } from "@shapething/shacl-renderer";
import { useMemo, useState } from "react";
import { useRendererSettings } from "../app/rendererProps.ts";
import type { Resource } from "../data-model/rdf.ts";
import { ChartFrame } from "./ChartFrame.tsx";
import {
  galleryColumns,
  galleryData,
  galleryShape,
  galleryShapes,
  type GalleryColumns,
  type GalleryData,
} from "./galleryData.ts";
import { useTermLinks } from "./resultTerms.tsx";
import type { QueryResult } from "./runQuery.ts";
import { useSeries } from "./useSeries.tsx";
import "./gallery.css";

const PAGE = 48;
const nodeShapes = [galleryShape];

// A gallery on its page: a card for each row its query finds.
export function Gallery({ term }: { term: Resource }) {
  const { enabled, running, again, drawn, problems, textOf } = useSeries(term, galleryColumns);
  const [shown, setShown] = useState(PAGE);
  const [found] = drawn;
  const result = found?.result;
  const key = JSON.stringify(found?.data);
  // The same graph for the same result: the renderer starts over for another one.
  const data = useMemo(
    () => result && galleryData(result, JSON.parse(key) as GalleryColumns, textOf, shown),
    [result, key, textOf, shown],
  );
  if (!enabled) return null;
  const count = result?.rows.length ?? 0;
  return (
    <ChartFrame running={running} again={again} problems={problems}>
      {data && (
        <>
          <Cards
            data={data}
            isPictured={found!.data.depictionColumn !== undefined}
            describe={result!.describe}
          />
          {count > shown && (
            <button
              type="button"
              className="st-button st-button-small"
              onClick={() => setShown(shown + PAGE)}
            >
              <Localized id="query-results-more" vars={{ count: Math.min(PAGE, count - shown) }} />
            </button>
          )}
        </>
      )}
    </ChartFrame>
  );
}

// The renderer's own list.
function Cards({
  data: { cards, things },
  isPictured,
  describe,
}: {
  data: GalleryData;
  isPictured: boolean;
  describe: QueryResult["describe"];
}) {
  const settings = useRendererSettings();
  const resolveLink = useTermLinks(things, describe);
  return (
    <div className="st-gallery" data-pictured={isPictured || undefined}>
      <ShaclRenderer
        {...settings}
        mode="list"
        shapesGraph={galleryShapes}
        nodeShapes={nodeShapes}
        dataGraph={cards}
        enableMissingShapesGeneration={false}
        resolveLink={resolveLink}
      />
    </div>
  );
}
