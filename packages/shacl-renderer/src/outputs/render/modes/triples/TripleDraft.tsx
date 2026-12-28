import type { NamedNode, Quad_Object, Quad_Subject, Term } from "@rdfjs/types";
import { Localized } from "@fluent/react";
import { useMemo, useState } from "react";
import { factory } from "@/helpers/factory.ts";
import { st } from "@/helpers/namespaces.ts";
import { transact } from "@/helpers/reactiveRdfStore.ts";
import type { TableGraphs } from "@/outputs/render/components/ResourceTable/index.tsx";
import { useDefaultObject } from "@/outputs/render/hooks/useDefaultObject.tsx";
import WidgetSlot from "@/outputs/render/modes/edit/WidgetSlot.tsx";
import { PropertyUIElement } from "@/structure/PropertyUIElement.ts";
import {
  anyValueShape,
  declaredShapes,
  iriShape,
  type TripleShapes,
} from "@/structure/tripleShapes.ts";

const none = factory.namedNode("");

/**
 * The row a new triple is filled in on. It is only written once it is whole, by its Add button.
 * With `about` it is among that subject's rows, so without a cell for the subject.
 */
export default function TripleDraft({
  about,
  graphs,
  shapes,
  ids,
  onClose,
}: {
  about?: Quad_Subject;
  graphs: TableGraphs;
  shapes: TripleShapes;
  // Of the column headers, which name the fields.
  ids: { subject: string; predicate: string; object: string };
  onClose: () => void;
}) {
  const { dataGraph } = graphs;
  const [subject, setSubject] = useState<Quad_Subject>(about ?? none);
  const [predicate, setPredicate] = useState<NamedNode>(none);
  const [chosen, setChosen] = useState<{ predicate: NamedNode; object: Term }>();
  const [isIncomplete, setIsIncomplete] = useState(false);

  const iriElement = useMemo(
    () =>
      new PropertyUIElement({
        ...graphs,
        focusNode: st("newTriple"),
        propertyShapes: [iriShape(shapes)],
      }),
    [graphs, shapes],
  );
  const objectElement = useMemo(() => {
    const declared = declaredShapes(shapes, subject, predicate, dataGraph);
    return new PropertyUIElement({
      ...graphs,
      focusNode: subject,
      propertyShapes: declared.length > 0 ? declared : [anyValueShape(shapes, predicate)],
    });
  }, [graphs, shapes, subject, predicate, dataGraph]);
  const defaultObject = useDefaultObject(objectElement, true);
  // What was filled in for another predicate may not be a value of this one.
  const object = chosen?.predicate.equals(predicate) ? chosen.object : defaultObject;

  const add = () => {
    if (!subject.value || !predicate.value || !object?.value) {
      setIsIncomplete(true);
      return;
    }
    transact(dataGraph, () =>
      dataGraph.addQuad(factory.quad(subject, predicate, object as Quad_Object)),
    );
    onClose();
  };

  return (
    <tr className="st-triples-mode__draft">
      {!about && (
        <th scope="rowgroup">
          <WidgetSlot
            propertyUIElement={iriElement}
            object={subject}
            labelledBy={ids.subject}
            setTerm={(term) => setSubject(term as NamedNode)}
            // eslint-disable-next-line jsx-a11y/no-autofocus -- the row was just asked for
            autoFocus
          />
        </th>
      )}
      <td>
        <WidgetSlot
          propertyUIElement={iriElement}
          object={predicate}
          labelledBy={ids.predicate}
          setTerm={(term) => setPredicate(term as NamedNode)}
          // eslint-disable-next-line jsx-a11y/no-autofocus -- the row was just asked for
          autoFocus={about !== undefined}
        />
      </td>
      <td>
        {predicate.value && object && (
          <WidgetSlot
            key={predicate.value}
            propertyUIElement={objectElement}
            object={object}
            labelledBy={ids.object}
            setTerm={(term) => setChosen({ predicate, object: term })}
          />
        )}
        <div className="st-triples-mode__draft-actions">
          {isIncomplete && (
            <Localized id="triples-draft-incomplete">
              <span role="alert">Fill in the subject, predicate and object</span>
            </Localized>
          )}
          <Localized id="triples-draft-cancel">
            <button type="button" className="st-button" onClick={onClose}>
              Cancel
            </button>
          </Localized>
          <Localized id="triples-draft-add">
            <button type="button" className="st-button st-button--primary" onClick={add}>
              Add
            </button>
          </Localized>
        </div>
      </td>
    </tr>
  );
}
