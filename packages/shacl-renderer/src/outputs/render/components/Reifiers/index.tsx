import ModalPresence from "@/outputs/render/components/Modal/ModalPresence.tsx";
import { useState } from "react";
import { createPortal } from "react-dom";
import type { Quad, Quad_Subject, Term } from "@rdfjs/types";
import { Localized, useLocalization } from "@fluent/react";
import { factory } from "@/helpers/factory.ts";
import { freshIri } from "@/helpers/freshIri.ts";
import { Chevron, Plus } from "@/helpers/icons.tsx";
import { rdf, sh } from "@/helpers/namespaces.ts";
import { transact } from "@/helpers/reactiveRdfStore.ts";
import { createStagingGraph, type StagingGraph } from "@/helpers/stagingGraph.ts";
import { termKey } from "@/helpers/termKey.ts";
import { focusNodeLabel, groupLabel } from "@/resolution/label.ts";
import { seedDefaultValues } from "@/structure/defaultValues.ts";
import { reifiersOf, removeReifier } from "@/structure/reifiers.ts";
import { seedTargetClassTypes } from "@/structure/targetClassTypes.ts";
import type { PropertyUIElement } from "@/structure/PropertyUIElement.ts";
import Modal from "@/outputs/render/components/Modal/index.tsx";
import ModalActions from "@/outputs/render/components/Modal/ModalActions.tsx";
import ReifierForm from "@/outputs/render/components/Reifiers/ReifierForm.tsx";
import { useContentLanguage } from "@/outputs/render/hooks/useContentLanguage.tsx";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import { useInterfaceLanguage } from "@/outputs/render/hooks/useInterfaceLanguage.tsx";
import { nestedNodeElement, useNestedNode } from "@/outputs/render/hooks/useNestedNode.ts";
import { useReactiveRead } from "@/outputs/render/hooks/useReactiveRead.tsx";
import NodeUIElementChildren from "@/outputs/render/modes/view/NodeUIElementChildren.tsx";
import "./style.css";

type Props = {
  propertyUIElement: PropertyUIElement;
  value: Term;
  // Edit mode: reifiers can be added, edited and removed.
  editable?: boolean;
};

/**
 * What is said about one statement (RDF 1.2 reifiers), for a property shape with a sh:reifierShape:
 * a collapsed list below the value, each opening in a modal rendered through those shapes. In edit
 * mode also a button to add one. Both are named after the reifier shape (its rdfs:label or
 * sh:name): "Add proof" for a shape named "Proof".
 */
export default function Reifiers(props: Props) {
  const nodeShapes = props.propertyUIElement.reifierShapes();
  const triple = props.propertyUIElement.tripleOf(props.value);
  if (!nodeShapes.length || !triple) return null;
  return <ReifiersOfTriple {...props} nodeShapes={nodeShapes} triple={triple} />;
}

// "Proof" within a sentence ("Add proof"), an abbreviation ("DOI") as it is.
const midSentence = (label: string, locale: string) =>
  /^\p{Lu}(?!\p{Lu})/u.test(label)
    ? label.charAt(0).toLocaleLowerCase(locale) + label.slice(1)
    : label;

function ReifiersOfTriple({
  propertyUIElement,
  nodeShapes,
  triple,
  editable = false,
}: Props & { nodeShapes: Quad_Subject[]; triple: Quad }) {
  const { shapesGraph, dataGraph } = propertyUIElement;
  const { readOnlyGraph } = useEnvironment();
  const { activeInterfaceLanguage } = useInterfaceLanguage();
  const { activeLanguage } = useContentLanguage();
  const { l10n } = useLocalization();
  const [viewed, setViewed] = useState<Quad_Subject>();
  const [draft, setDraft] = useState<{
    reifier: Quad_Subject;
    staging: StagingGraph;
    isNew: boolean;
  }>();

  const name =
    nodeShapes
      .map((node) => groupLabel({ node, shapesGraph, languages: [activeInterfaceLanguage] }))
      .find((label) => label !== undefined) ?? l10n.getString("reifier-label", null, "Reifier");
  const label = midSentence(name, activeInterfaceLanguage);

  const tripleKey = termKey(triple as Term);
  // A value that isn't in the data yet (the empty widget, a default) has no statement to reify.
  const { stated, reifiers } = useReactiveRead(
    dataGraph,
    `reifiers@${tripleKey}@${activeLanguage}`,
    () => ({
      stated: dataGraph.getQuads(triple.subject, triple.predicate, triple.object).length > 0,
      reifiers: reifiersOf(triple, dataGraph).map((reifier) => ({
        reifier,
        label: focusNodeLabel({
          term: reifier,
          nodeShapes,
          shapesGraph,
          dataGraph,
          languages: [activeLanguage],
        }),
      })),
    }),
  );

  const viewedNode = useNestedNode(propertyUIElement, viewed, { nodeShapes });
  if (!stated) return null;

  const labelOf = (reifier: Quad_Subject) => {
    const index = reifiers.findIndex((other) => other.reifier.equals(reifier));
    return reifiers[index]?.label ?? (reifiers.length > 1 ? `${name} ${index + 1}` : name);
  };
  const isReadOnly = (reifier: Quad_Subject) =>
    Boolean(readOnlyGraph?.getQuads(reifier, rdf("reifies"), triple as Term).length);

  const add = () => {
    // A blank node, as Turtle's own {| ... |} makes, unless the shape wants an IRI.
    const wantsIri = nodeShapes.some((shape) => {
      const kinds = shapesGraph.getQuads(shape, sh("nodeKind"));
      return kinds.length > 0 && kinds.every(({ object }) => object.equals(sh("IRI")));
    });
    const reifier = wantsIri ? freshIri(shapesGraph) : factory.blankNode();
    const staging = createStagingGraph(dataGraph, (store) => {
      store.addQuad(factory.quad(reifier, rdf("reifies"), triple));
      const node = nestedNodeElement(propertyUIElement, reifier, { nodeShapes, dataGraph: store });
      seedTargetClassTypes(node);
      seedDefaultValues(node);
    });
    setDraft({ reifier, staging, isNew: true });
  };

  const edit = (reifier: Quad_Subject) => {
    setViewed(undefined);
    setDraft({ reifier, staging: createStagingGraph(dataGraph), isNew: false });
  };

  const remove = (reifier: Quad_Subject) => {
    setViewed(undefined);
    transact(dataGraph, () => removeReifier(reifier, triple, dataGraph));
  };

  if (!editable && reifiers.length === 0) return null;

  return (
    <div className="st-reifiers">
      {reifiers.length > 0 && (
        <details className="st-reifiers__list">
          <summary className="st-reifiers__summary">
            <Chevron />
            <Localized id="reifiers-summary" vars={{ label: name, count: reifiers.length }}>
              <span>{`${name} (${reifiers.length})`}</span>
            </Localized>
          </summary>
          <ul className="st-reifiers__items">
            {reifiers.map(({ reifier }) => (
              <li key={termKey(reifier)}>
                <button
                  type="button"
                  className="st-reifiers__item"
                  aria-haspopup="dialog"
                  onClick={() => setViewed(reifier)}
                >
                  {labelOf(reifier)}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
      {editable && (
        <button
          type="button"
          className="st-button st-button--text st-reifiers__add"
          aria-haspopup="dialog"
          onClick={add}
        >
          <Plus />
          <Localized id="reifiers-add" vars={{ name, label }}>
            <span>{`Add ${label}`}</span>
          </Localized>
        </button>
      )}
      {/* On <body>, as ResourceEditButton's modal: the form in it can't be inside the outer form. */}
      <ModalPresence>
        {viewed &&
          viewedNode &&
          createPortal(
            <Modal open onClose={() => setViewed(undefined)} title={labelOf(viewed)}>
              <div className="st-view-mode">
                <NodeUIElementChildren nodeUiElement={viewedNode} />
              </div>
              {editable && !isReadOnly(viewed) && (
                <ModalActions>
                  <button type="button" className="st-button" onClick={() => remove(viewed)}>
                    <Localized id="reifiers-remove">Remove</Localized>
                  </button>
                  <button type="button" className="st-button" onClick={() => edit(viewed)}>
                    <Localized id="reifiers-edit">Edit</Localized>
                  </button>
                </ModalActions>
              )}
            </Modal>,
            document.body,
          )}
      </ModalPresence>
      <ModalPresence>
        {draft &&
          createPortal(
            <ReifierForm
              {...draft}
              propertyUIElement={propertyUIElement}
              nodeShapes={nodeShapes}
              name={name}
              label={label}
              title={draft.isNew ? undefined : labelOf(draft.reifier)}
              onClose={() => setDraft(undefined)}
            />,
            document.body,
          )}
      </ModalPresence>
    </div>
  );
}
