import { Localized } from "@fluent/react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { useCommit, useDataModel } from "../../data-model/dataModelContext.ts";
import { deleteNode, isOwn } from "../../data-model/editGraphs.ts";
import type { Resource } from "../../data-model/rdf.ts";
import { useTermLabel } from "../termLabel.ts";

// Deletes a node of the data model's own graph, after asking. Its page is gone then: this goes up
// to the route above it, e.g. the list it was in - once the edited data model is in place. The
// commit lands in a transition, so going up straight away would show the list as it was, and a list
// that opens its first item (SelectFirst) could open the deleted one again.
export function DeleteButton({ term }: { term: Resource }) {
  const dataModel = useDataModel();
  const commit = useCommit();
  const navigate = useNavigate();
  const termLabel = useTermLabel();
  const dialog = useRef<HTMLDialogElement>(null);
  const [deleting, setDeleting] = useState(false);
  const own = isOwn(dataModel, term);

  useEffect(() => {
    if (deleting && !own) navigate("..");
  }, [deleting, own, navigate]);

  if (!own) return null;

  const remove = () => {
    dialog.current?.close();
    setDeleting(true);
    commit(deleteNode(dataModel, term));
  };

  return (
    <>
      <button
        type="button"
        className="st-button st-button--delete"
        onClick={() => dialog.current?.showModal()}
      >
        <Localized id="delete" />
      </button>
      {/* No <form method="dialog">: inside an edit form (see EditDialog) its submit would bubble
          up to the renderer's form and save the edit. */}
      <dialog ref={dialog} className="st-modal st-confirm">
        <div className="st-modal__content">
          <header className="st-modal__header">
            <h2 className="st-modal__title">
              <Localized id="delete-title" vars={{ label: termLabel(term) }} />
            </h2>
          </header>
          <p>
            <Localized id="delete-description" />
          </p>
          <footer className="st-confirm__actions">
            <button
              type="button"
              className="st-button"
              autoFocus
              onClick={() => dialog.current?.close()}
            >
              <Localized id="cancel" />
            </button>
            <button type="button" className="st-button st-button--delete" onClick={remove}>
              <Localized id="delete" />
            </button>
          </footer>
        </div>
      </dialog>
    </>
  );
}
