import { useMemo, useRef, useState, type FormEvent } from "react";
import type { BlankNode, NamedNode, Quad_Subject } from "@rdfjs/types";
import { Localized } from "@fluent/react";
import type { StagingGraph } from "@/helpers/stagingGraph.ts";
import { termKey } from "@/helpers/termKey.ts";
import { worstSeverity } from "@/helpers/worstSeverity.ts";
import type { PropertyUIElement } from "@/structure/PropertyUIElement.ts";
import Modal from "@/outputs/render/components/Modal/index.tsx";
import NodeValidationMessages from "@/outputs/render/components/ValidationMessages/NodeValidationMessages.tsx";
import { environmentContext } from "@/outputs/render/contexts/environmentContext.tsx";
import { submitAttemptContext } from "@/outputs/render/contexts/submitAttemptContext.tsx";
import type { ValidationResult } from "@/outputs/render/contexts/validationContext.tsx";
import ValidationContextProvider from "@/outputs/render/contexts/ValidationContextProvider.tsx";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import { useNestedNode } from "@/outputs/render/hooks/useNestedNode.ts";
import NodeUIElementChildren from "@/outputs/render/modes/edit/NodeUIElementChildren.tsx";

const signature = (staging: StagingGraph) => {
  const { additions, deletions } = staging.changes();
  return [additions, deletions]
    .map((quads) =>
      quads
        .map((quad) =>
          [quad.subject, quad.predicate, quad.object, quad.graph].map(termKey).join(" "),
        )
        .sort()
        .join("\n"),
    )
    .join("\n\n");
};

/**
 * The form of one reifier in a modal, new or existing, edited in a staging copy of the graph that
 * is only written on Done. The reifier is validated against its own shapes here, where its fields
 * are: the outer form can only say that the statement's reifier is not valid.
 */
export default function ReifierForm({
  propertyUIElement,
  nodeShapes,
  reifier,
  staging,
  isNew,
  name,
  label,
  title,
  onClose,
}: {
  propertyUIElement: PropertyUIElement;
  nodeShapes: Quad_Subject[];
  reifier: Quad_Subject;
  staging: StagingGraph;
  isNew: boolean;
  // What a reifier is called, e.g. "Proof", and within a sentence, "proof".
  name: string;
  label: string;
  // The label of an existing reifier.
  title?: string;
  onClose: () => void;
}) {
  const environment = useEnvironment();
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  // What was seeded into a new reifier is not a change to ask about.
  const [opened] = useState(() => signature(staging));
  const node = useNestedNode(propertyUIElement, reifier, {
    nodeShapes,
    dataGraph: staging.dataGraph,
  });

  // The fields validate and look up their data in the staging copy, with the reifier as focus node.
  const stagedEnvironment = useMemo(
    () => ({
      ...environment,
      dataGraph: staging.dataGraph,
      focusNode: reifier as NamedNode | BlankNode,
      nodeShapes,
    }),
    [environment, staging, reifier, nodeShapes],
  );

  // As in EditModeWrapper: an untouched new reifier shows no errors before the first Done.
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(!isNew);
  const submitAttempt = useMemo(
    () => ({ hasAttemptedSubmit, markSubmitAttempted: () => setHasAttemptedSubmit(true) }),
    [hasAttemptedSubmit],
  );
  const validateNowRef = useRef<(() => Promise<ValidationResult[]>) | undefined>(undefined);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // React events bubble through the portal, to the outer form.
    event.stopPropagation();
    // Enter submits without the field being left, which is what writes its value.
    const active = document.activeElement;
    if (active instanceof HTMLElement && event.currentTarget.contains(active)) {
      active.blur();
      active.focus({ preventScroll: true });
    }
    setHasAttemptedSubmit(true);
    const results = (await validateNowRef.current?.()) ?? [];
    if (worstSeverity(results) === "Violation") return;
    staging.commit();
    onClose();
  };

  const requestClose = () => {
    if (signature(staging) === opened) onClose();
    else setConfirmDiscard(true);
  };

  return (
    <environmentContext.Provider value={stagedEnvironment}>
      <Modal
        open
        onClose={requestClose}
        title={
          title ?? (
            <Localized id="reifiers-add-title" vars={{ name, label }}>
              <span>{`Add ${label}`}</span>
            </Localized>
          )
        }
        dataGraph={staging.dataGraph}
      >
        <submitAttemptContext.Provider value={submitAttempt}>
          <ValidationContextProvider validateNowRef={validateNowRef}>
            <form className="st-edit-mode" onSubmit={submit}>
              <NodeValidationMessages />
              {node && <NodeUIElementChildren nodeUiElement={node} autoFocusFirst={isNew} />}
              <div className="st-reifiers__actions">
                <button type="submit" className="st-button st-button--primary">
                  <Localized id="reifiers-done">Done</Localized>
                </button>
              </div>
            </form>
          </ValidationContextProvider>
        </submitAttemptContext.Provider>
      </Modal>
      <Modal
        open={confirmDiscard}
        onClose={() => setConfirmDiscard(false)}
        title={<Localized id="reifiers-discard-title">Discard changes?</Localized>}
      >
        <Localized id="reifiers-discard-message" vars={{ label }}>
          <p>{`Your changes to the ${label} are not kept.`}</p>
        </Localized>
        <div className="st-reifiers__actions">
          <button
            type="button"
            className="st-button st-button--text"
            onClick={() => setConfirmDiscard(false)}
          >
            <Localized id="reifiers-discard-cancel">Keep editing</Localized>
          </button>
          <button type="button" className="st-button st-button--danger" onClick={onClose}>
            <Localized id="reifiers-discard-confirm">Discard</Localized>
          </button>
        </div>
      </Modal>
    </environmentContext.Provider>
  );
}
