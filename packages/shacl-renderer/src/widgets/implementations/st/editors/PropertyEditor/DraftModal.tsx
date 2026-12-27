import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Localized } from "@fluent/react";
import type { StagingGraph } from "@/helpers/stagingGraph.ts";
import DiscardModal from "@/outputs/render/components/Modal/DiscardModal.tsx";
import Modal from "@/outputs/render/components/Modal/index.tsx";
import ModalActions from "@/outputs/render/components/Modal/ModalActions.tsx";
import NodeUIElementChildren from "@/outputs/render/modes/edit/NodeUIElementChildren.tsx";
import type { NodeUIElement } from "@/structure/NodeUIElement.ts";

/**
 * A property shape or group opened in the PropertyEditor's modal - an existing one to edit, or a
 * new one to create. Edited on a StagingGraph, so nothing is written until it is submitted.
 */
export type Draft = {
  title: ReactNode;
  // "Update" for an existing node, like every other edit-in-place modal; "Save" for a new one.
  submitLabel: ReactNode;
  // Plain-text name for the discard prompt.
  label: string;
  staging: StagingGraph;
  node: NodeUIElement;
  // Writes the staged changes (and, for a new node, whatever links it in) as one undo step.
  save: () => void;
  // An existing node's way out of the shape - removing a property, deleting a group. Throws away
  // whatever was staged.
  remove?: { label: ReactNode; run: () => void };
};

export default function DraftModal({ draft, onClose }: { draft: Draft; onClose: () => void }) {
  // A new node's staging graph starts out seeded (its rdf:type, its sh:order) - those aren't the
  // user's edits, so only changes beyond them ask before being thrown away.
  const [untouched] = useState(() => draft.staging.fingerprint());
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const requestClose = () => {
    if (draft.staging.fingerprint() === untouched) onClose();
    else setConfirmDiscard(true);
  };

  // Portaled with a <form> of its own: rendered inline it would sit inside the page's own edit
  // <form>, where a nested one isn't allowed (see ResourceEditButton).
  return createPortal(
    <>
      <Modal
        open
        onClose={requestClose}
        title={draft.title}
        size="large"
        dataGraph={draft.staging.dataGraph}
      >
        <form
          className="st-property-editor__draft-form"
          onSubmit={(event) => {
            event.preventDefault();
            draft.save();
            onClose();
          }}
        >
          <NodeUIElementChildren nodeUiElement={draft.node} autoFocusFirst />
          <ModalActions>
            {draft.remove && (
              <button
                type="button"
                className="st-button st-button--danger st-property-editor__draft-remove"
                onClick={() => {
                  onClose();
                  draft.remove?.run();
                }}
              >
                {draft.remove.label}
              </button>
            )}
            <button type="button" className="st-button" onClick={requestClose}>
              <Localized id="property-editor-cancel">Cancel</Localized>
            </button>
            <button type="submit" className="st-button st-button--primary">
              {draft.submitLabel}
            </button>
          </ModalActions>
        </form>
      </Modal>
      <DiscardModal
        open={confirmDiscard}
        onKeep={() => setConfirmDiscard(false)}
        onDiscard={onClose}
      >
        <Localized id="autocomplete-option-discard-message" vars={{ label: draft.label }}>
          {`Discard your changes to ${draft.label}? This cannot be undone.`}
        </Localized>
      </DiscardModal>
    </>,
    document.body,
  );
}
