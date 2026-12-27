import { useContext, useEffect, useId, useRef, type ReactNode } from "react";
import type { RdfStore } from "rdf-stores";
import { Close } from "@/helpers/icons.tsx";
import { Localized } from "@fluent/react";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import { undoRedoScopeContext } from "@/outputs/render/contexts/undoRedoScopeContext.tsx";
import { closeDialog, isLeaving, stayDialog } from "./closeDialog.ts";
import { usePresentDialog } from "./ModalPresence.tsx";
import "./style.css";

type Props = {
  className?: string;
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  // The reactive store this modal's own content edits, if it's a staging graph separate from the
  // outer form's (see AutoCompleteEditor/InstancesSelectEditor's create-new flow,
  // AutoCompleteOption's edit-in-place flow) - wires Ctrl+Z/Ctrl+Y to that graph's own undo/redo
  // history (see helpers/reactiveRdfStore.ts) scoped to this dialog, so it doesn't leak out to (or
  // get shadowed by) the outer form's own Ctrl+Z handling for the live dataGraph. Omit when this
  // modal's content doesn't edit a graph of its own (e.g. a plain confirmation, or a read-only
  // view-in-place).
  dataGraph?: RdfStore;
  // "default" sizes the dialog to fit its content, same as before this prop existed. "large" gives
  // it a fixed, much bigger viewport-relative footprint (see style.css) for content that benefits
  // from more room to breathe - e.g. AutoCompleteEditor's own facet-search modal, whose two-column
  // layout otherwise has nothing to flex-grow into.
  size?: "default" | "large";
};

// A generic modal dialog built on the native <dialog> element - showModal()/close() bring focus
// trapping, Escape-to-close and a ::backdrop for free, so there's no need to hand-roll those.
export default function Modal({
  open,
  onClose,
  title,
  children,
  className,
  dataGraph,
  size = "default",
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  // Tracks whether the mousedown that started this click sequence was itself on the backdrop.
  // Some modal content (e.g. PropertyPathEditor's predicate combobox, which - unlike every other
  // combobox in the app - flows in-place instead of overlaying, see its own style.css) can reflow
  // between mousedown and click as a side effect of that mousedown (blurring a focused input closes
  // its suggestions dropdown). If the element originally under the pointer moves or disappears, the
  // browser can resolve the resulting click's target to the <dialog> itself even though the user
  // never touched the backdrop - requiring the mousedown to *also* have hit the backdrop rules that
  // false positive out while still catching a genuine backdrop click (mousedown and click both land
  // on unmoving backdrop space).
  const backdropMouseDownRef = useRef(false);
  const titleId = useId();
  const { enableUndoRedo } = useEnvironment();
  const undoRedoScope = useContext(undoRedoScopeContext);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      stayDialog(dialog);
      if (!dialog.open) dialog.showModal();
    } else void closeDialog(dialog);
  }, [open]);
  usePresentDialog(dialogRef);

  // Pushed for as long as this modal is actually open and editing a graph of its own - popped on
  // close/unmount, so EditModeWrapper's single Ctrl+Z/Ctrl+Y listener (see undoRedoScopeContext)
  // falls back to the outer form's own dataGraph again once nothing here needs the override.
  useEffect(() => {
    if (!undoRedoScope || !dataGraph || !open) return;
    return undoRedoScope.push({ dataGraph, enabled: enableUndoRedo ?? true });
  }, [undoRedoScope, dataGraph, open, enableUndoRedo]);

  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- backdrop click-to-close; Escape is handled natively by <dialog>
    <dialog
      ref={dialogRef}
      className={`st-modal${size === "large" ? " st-modal--large" : ""} ${className ?? ""}`}
      aria-labelledby={titleId}
      // "close" and "cancel" don't natively bubble, but React simulates bubbling for them through
      // the *React* tree regardless (not the DOM tree, so portaling this component wouldn't help
      // either) - when a Modal is opened from inside another Modal's content (e.g. LabelViewer's
      // view-in-place drilling into a nested IRI), the inner dialog's own native event would
      // otherwise also invoke the outer Modal's onClose/onCancel. Guard on the real event target,
      // exactly like the backdrop-click check below, so each Modal only reacts to its own dialog.
      onClose={(event) => {
        if (event.target !== dialogRef.current) return;
        // Not closed by its `open`: a browser closes a dialog without "cancel" at a second Escape in
        // a row. Back open, for onClose to decide, as below.
        if (isLeaving(dialogRef.current)) return;
        // About an earlier closing: "close" comes a moment later, when it can be open again.
        if (dialogRef.current.open) return;
        if (open) dialogRef.current.showModal();
        onClose();
      }}
      // Escape's native default action is to close the dialog immediately, then fire "close" -
      // by then `onClose` would run after the fact, too late for a caller that wants a chance to
      // block the close (e.g. to confirm discarding unsaved changes) the same way it already can
      // for the header button/backdrop below. Preventing "cancel" stops that default action, so
      // Escape instead funnels through the exact same pre-close `onClose` call as the other two.
      onCancel={(event) => {
        if (event.target !== dialogRef.current) return;
        event.preventDefault();
        // On its way out already.
        if (isLeaving(dialogRef.current)) return;
        // A typed value is only written when its field loses focus, which Escape doesn't cause as a
        // click elsewhere does - onClose would find nothing changed.
        const active = document.activeElement;
        if (active instanceof HTMLElement && dialogRef.current?.contains(active)) active.blur();
        onClose();
      }}
      // A click landing directly on the <dialog> element (rather than bubbling up from
      // .st-modal__content) is a click on its ::backdrop - the standard way to detect that,
      // since the backdrop pseudo-element isn't a reachable event target of its own. Also requiring
      // the mousedown to have hit the backdrop (see backdropMouseDownRef above) guards against a
      // false positive from in-modal content reflowing mid-click.
      onMouseDown={(event) => {
        backdropMouseDownRef.current = event.target === dialogRef.current;
      }}
      onClick={(event) => {
        if (backdropMouseDownRef.current && event.target === dialogRef.current) onClose();
      }}
    >
      <div className="st-modal__content">
        <header className="st-modal__header">
          <h2 id={titleId} className="st-modal__title">
            {title}
          </h2>
          <Localized id="modal-close" attrs={{ "aria-label": true }}>
            <button type="button" className="st-icon-button" aria-label="Close" onClick={onClose}>
              <Close />
            </button>
          </Localized>
        </header>
        {children}
      </div>
    </dialog>
  );
}
