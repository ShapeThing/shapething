import type { ReactNode } from "react";
import { Localized } from "@fluent/react";
import Modal from "@/outputs/render/components/Modal/index.tsx";
import ModalActions from "@/outputs/render/components/Modal/ModalActions.tsx";

type Props = {
  open: boolean;
  onKeep: () => void;
  onDiscard: () => void;
  // What would be lost.
  children: ReactNode;
};

// Asked when a modal with unsaved changes is closed. Rendered beside that modal, not inside it.
export default function DiscardModal({ open, onKeep, onDiscard, children }: Props) {
  return (
    <Modal
      open={open}
      onClose={onKeep}
      title={<Localized id="autocomplete-option-discard-title">Discard changes?</Localized>}
    >
      <p className="st-modal__message">{children}</p>
      <ModalActions>
        <button type="button" className="st-button" onClick={onKeep}>
          <Localized id="autocomplete-option-discard-cancel">Keep editing</Localized>
        </button>
        <button type="button" className="st-button st-button--danger" onClick={onDiscard}>
          <Localized id="autocomplete-option-discard-confirm">Discard</Localized>
        </button>
      </ModalActions>
    </Modal>
  );
}
