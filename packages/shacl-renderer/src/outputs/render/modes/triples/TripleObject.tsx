import type { NamedNode, Quad, Quad_Subject, Term } from "@rdfjs/types";
import { useCallback, useMemo } from "react";
import { Localized } from "@fluent/react";
import { Minus } from "@/helpers/icons.tsx";
import { shui } from "@/helpers/namespaces.ts";
import { termKey } from "@/helpers/termKey.ts";
import type { TableGraphs } from "@/outputs/render/components/ResourceTable/index.tsx";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import { useReactiveRead } from "@/outputs/render/hooks/useReactiveRead.tsx";
import { useSlotResolution } from "@/outputs/render/hooks/useSlotResolution.tsx";
import WidgetSlot from "@/outputs/render/modes/edit/WidgetSlot.tsx";
import ResourceName from "@/outputs/render/modes/triples/ResourceName.tsx";
import { PropertyUIElement } from "@/structure/PropertyUIElement.ts";
import { declaredShapes, shapeByValue, type TripleShapes } from "@/structure/tripleShapes.ts";

type Props = {
  triple: Quad;
  graphs: TableGraphs;
  shapes: TripleShapes;
  labelledBy: string;
};

/**
 * A triple's object, in the editor edit mode has for it, and the button that removes the triple.
 * One that is also in Environment.readOnlyGraph has its viewer, and can't be removed.
 */
export default function TripleObject({ triple, graphs, shapes, labelledBy }: Props) {
  const { subject, predicate, object } = triple;
  const { readOnlyGraph } = useEnvironment();
  const isReadOnly = Boolean(readOnlyGraph?.countQuads(subject, predicate, object, null));
  const byValue = useMemo(
    () =>
      new PropertyUIElement({
        ...graphs,
        focusNode: subject as Quad_Subject,
        propertyShapes: [shapeByValue(shapes, predicate as NamedNode, object)],
      }),
    [graphs, shapes, subject, predicate, object],
  );
  return (
    <div className="st-triples-mode__object">
      {object.termType === "NamedNode" || object.termType === "Literal" ? (
        <ObjectSlot
          triple={triple}
          graphs={graphs}
          shapes={shapes}
          labelledBy={labelledBy}
          byValue={byValue}
          isReadOnly={isReadOnly}
        />
      ) : (
        // A blank node has rows of its own, found by its id: a form for it would show them twice.
        <ResourceName term={object} />
      )}
      <Localized id="triples-remove" attrs={{ title: true, "aria-label": true }}>
        <button
          type="button"
          className="st-button"
          title="Remove triple"
          aria-label="Remove triple"
          disabled={isReadOnly}
          onClick={() => byValue.removeObject(object)}
        >
          <Minus />
        </button>
      </Localized>
    </div>
  );
}

function ObjectSlot({
  triple: { subject, predicate, object },
  graphs,
  shapes,
  labelledBy,
  byValue,
  isReadOnly,
}: Props & { byValue: PropertyUIElement; isReadOnly: boolean }) {
  const { dataGraph } = graphs;
  const declared = useReactiveRead(
    dataGraph,
    `triple-shapes@${termKey(subject)}@${termKey(predicate)}`,
    () => declaredShapes(shapes, subject as Quad_Subject, predicate as NamedNode, dataGraph),
  );
  const byShape = useMemo(
    () =>
      declared.length > 0
        ? new PropertyUIElement({
            ...graphs,
            focusNode: subject as Quad_Subject,
            propertyShapes: declared,
          })
        : byValue,
    [graphs, subject, declared, byValue],
  );
  const { iri, meta } = useSlotResolution(byShape, object, {
    widgetPredicate: isReadOnly ? shui("viewer") : shui("editor"),
  });
  // A row is one value: not a widget for all of them at once, or a form for what the value links to.
  const isWhole =
    meta?.singleUnifiedWidget?.(byShape) ||
    iri?.equals(shui("DetailsEditor")) ||
    iri?.equals(shui("DetailsViewer"));
  const element = isWhole ? byValue : byShape;
  const setTerm = useCallback(
    (newTerm: Term) => element.replaceObject(object, newTerm),
    [element, object],
  );
  return (
    <WidgetSlot
      propertyUIElement={element}
      object={object}
      labelledBy={labelledBy}
      setTerm={setTerm}
    />
  );
}
