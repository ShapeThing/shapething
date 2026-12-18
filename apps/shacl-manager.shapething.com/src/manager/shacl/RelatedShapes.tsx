import { Localized } from "@fluent/react";
import { select } from "@shapething/shacl-renderer";
import { Suspense } from "react";
import { NavLink } from "react-router";
import { subjectPath, type Origin } from "../app/paths.ts";
import { termTitle, useTermLabel } from "../app/termLabel.ts";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { deactivatedClass } from "../data-model/editGraphs.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { termKey, type Resource } from "../data-model/rdf.ts";
import { termToSegment } from "../data-model/segments.ts";
import { cached, useCached } from "../data-model/storeCache.ts";
import { subjectBindings } from "./listTabs.ts";
import type { Subject } from "./useSubject.ts";
import relatedShapes from "./queries/relatedShapes.rq";

type RelatedShape = { shape: Resource; origin: Origin };

function loadRelatedShapes(dataModel: DataModel, subject: Subject, origin: Origin) {
  const key = `relatedShapes ${origin} ${subject.kind} ${termKey(subject.term)}`;
  return cached(dataModel.store, key, async () => {
    const rows = await select(
      relatedShapes,
      dataModel.store,
      subjectBindings(subject, origin, dataModel),
    );
    const byShape = new Map<string, RelatedShape>();
    for (const { related, relatedOrigin } of rows) {
      if (!byShape.has(termKey(related))) {
        byShape.set(termKey(related), { shape: related, origin: relatedOrigin.value as Origin });
      }
    }
    return [...byShape.values()];
  });
}

// Below a shape's Meta, headed as its groups are: the shapes that also apply to its focus nodes.
// Nothing while they load, nor when there are none.
export function RelatedShapesSection({ subject, origin }: { subject: Subject; origin: Origin }) {
  return (
    <Suspense key={`${origin} ${subject.kind} ${termKey(subject.term)}`} fallback={null}>
      <RelatedShapes subject={subject} origin={origin} />
    </Suspense>
  );
}

// The shapes that also apply to the subject's focus nodes, through a target other than
// sh:targetClass.
function RelatedShapes({ subject, origin }: { subject: Subject; origin: Origin }) {
  const dataModel = useDataModel();
  const termLabel = useTermLabel();
  const related = useCached(loadRelatedShapes(dataModel, subject, origin));
  if (related.length === 0) return null;

  return (
    <section className="st-related-shapes">
      <h3 className="st-related-shapes__title">
        <Localized id="related-shapes" />
      </h3>
      <ul className="st-related">
        {related.map(({ shape, origin }) => (
          <li key={termKey(shape)}>
            <NavLink
              to={subjectPath(origin, "shape", termToSegment(shape, dataModel))}
              title={termTitle(shape, dataModel)}
              className={deactivatedClass(dataModel, shape)}
            >
              {termLabel(shape)}
            </NavLink>
          </li>
        ))}
      </ul>
    </section>
  );
}
