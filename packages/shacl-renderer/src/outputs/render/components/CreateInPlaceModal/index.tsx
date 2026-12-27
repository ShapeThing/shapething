import { useState } from "react";
import { Localized } from "@fluent/react";
import type { CreateInPlace, CreateInPlaceDraft } from "@/outputs/render/hooks/useCreateInPlace.ts";
import DraftFocusNodeEditor from "@/outputs/render/components/FocusNodeEditor/DraftFocusNodeEditor.tsx";
import DiscardModal from "@/outputs/render/components/Modal/DiscardModal.tsx";
import Modal from "@/outputs/render/components/Modal/index.tsx";
import ModalActions from "@/outputs/render/components/Modal/ModalActions.tsx";
import NodeUIElementChildren from "@/outputs/render/modes/edit/NodeUIElementChildren.tsx";

type Props = Pick<CreateInPlace, "hasChanges" | "cancel" | "renameSubject"> & {
  draft: CreateInPlaceDraft;
  // Commits the draft.
  onCreate: () => void;
};

// The form of a "Create new…" draft (useCreateInPlace), rendered for as long as there is one.
export default function CreateInPlaceModal({
  draft,
  hasChanges,
  cancel,
  renameSubject,
  onCreate,
}: Props) {
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const requestClose = () => {
    if (hasChanges()) setConfirmDiscard(true);
    else cancel();
  };

  return (
    <>
      <Modal
        open
        onClose={requestClose}
        title={<Localized id="create-new-reference-title">New item</Localized>}
        dataGraph={draft.dataGraph}
      >
        <DraftFocusNodeEditor draft={draft} renameSubject={renameSubject} />
        <NodeUIElementChildren nodeUiElement={draft.node} />
        <ModalActions>
          <button type="button" className="st-button" onClick={requestClose}>
            <Localized id="modal-cancel">Cancel</Localized>
          </button>
          <button type="button" className="st-button st-button--primary" onClick={onCreate}>
            <Localized id="create-new-reference-done">Create</Localized>
          </button>
        </ModalActions>
      </Modal>
      <DiscardModal
        open={confirmDiscard}
        onKeep={() => setConfirmDiscard(false)}
        onDiscard={cancel}
      >
        <Localized id="create-new-reference-discard-message">
          Discard this new item? What you filled in is lost.
        </Localized>
      </DiscardModal>
    </>
  );
}
