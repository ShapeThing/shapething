import { useModal } from "./useModal.ts";
import type { NamedNode } from "@rdfjs/types";
import { ShaclRenderer } from "@shapething/shacl-renderer";
import { Suspense, use, useEffect, useRef, useState } from "react";
import { ErrorBoundary } from "../../ErrorBoundary.tsx";
import {
  type AddressBook,
  type ContactShapes,
  deleteContact,
  deleteUnlinkedFiles,
  mergeContacts,
  readContact,
  saveContact,
  saveMerged,
  saveNewContact,
} from "../../addressBook.ts";
import { MissingShape, Waiting } from "../common.tsx";

// Who is being edited in the dialog: someone in the book, or a new person, saved on Save. Or people
// that are the same person, as one: the first, with everything the others have (see mergeContacts).
export type Editing = { graph: NamedNode; isNew: boolean; name?: string; merge?: NamedNode[] };
type EditDialogProps = {
  book: AddressBook;
  shapesPromise: Promise<ContactShapes>;
  editing?: Editing;
  onClose: () => void;
  onSaved: (graph: NamedNode) => void;
  // After Delete removed the person's file.
  onDeleted: () => void;
};
// The form is only there while the dialog is open: every opening starts from the folder as it is.
export function EditDialog({
  book,
  shapesPromise,
  editing,
  onClose,
  onSaved,
  onDeleted,
}: EditDialogProps) {
  const [deleteError, setDeleteError] = useState<string>();

  // Someone in the book can be deleted from here; a new person or a merge has no file to remove.
  const canDelete = editing && !editing.isNew && !editing.merge;
  const remove = async () => {
    if (!editing || !confirm("Delete this person? Their file is removed from the folder.")) return;
    setDeleteError(undefined);
    try {
      await deleteContact(book, editing.graph);
      onDeleted();
    } catch (error) {
      setDeleteError(`The person could not be deleted: ${String(error)}`);
    }
  };
  // Whether the form holds changes that Save would save. A ref: nothing shows it.
  const dirtyRef = useRef(false);

  // The files uploaded in the form, such as a photo: the service worker says which (see
  // public/folders-sw.js). Once the dialog closes, the ones the saved contact doesn't link to are
  // deleted - all of them when it was cancelled.
  useEffect(() => {
    if (!editing || !navigator.serviceWorker) return;
    const uploads: string[] = [];
    const onMessage = ({ data }: MessageEvent) => {
      if (data?.type === "uploaded") uploads.push(...data.urls);
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => {
      navigator.serviceWorker.removeEventListener("message", onMessage);
      void deleteUnlinkedFiles(book, uploads).catch((error: unknown) => console.error(error));
    };
  }, [book, editing]);

  const dialogRef = useModal(Boolean(editing), () => {
    dirtyRef.current = false;
    setDeleteError(undefined);
  });

  // Closing with changes asks first. A value being typed is only in the form once its field is
  // left, so the field is left first, and the answer waits until that change is counted.
  const requestClose = async () => {
    const active = document.activeElement;
    const typing = active instanceof HTMLElement && dialogRef.current?.contains(active);
    if (typing) active.blur();
    await new Promise((resolve) => setTimeout(resolve));
    if (dirtyRef.current && !confirm("Close without saving? Your changes will be lost.")) {
      if (typing) active.focus();
      return;
    }
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      className="sheet"
      aria-labelledby="sheet-title"
      // Escape, and a click beside the sheet, close it - after asking, see requestClose.
      closedby="any"
      onCancel={(event) => {
        // A second Escape right after one that asked can't be stopped: the browser closes then.
        if (event.target !== dialogRef.current || !event.cancelable) return;
        event.preventDefault();
        void requestClose();
      }}
      // The renderer's own dialogs are <dialog>s too, and their close events bubble up to here.
      onClose={(event) => event.target === dialogRef.current && editing && onClose()}
    >
      {editing && (
        <>
          <header className="sheet__header">
            <h2 id="sheet-title" className="sheet__title">
              {editing.merge
                ? `Merge ${editing.merge.length} people`
                : editing.isNew
                  ? "New person"
                  : `Edit ${editing.name ?? "person"}`}
            </h2>
          </header>
          {deleteError && <p className="notice notice--error">{deleteError}</p>}
          <ErrorBoundary
            key={editing.graph.value}
            fallback={(error) => <p className="notice notice--error">{String(error)}</p>}
          >
            <EditForm
              book={book}
              shapesPromise={shapesPromise}
              editing={editing}
              onSaved={onSaved}
              onDirtyChange={(dirty) => (dirtyRef.current = dirty)}
              // In the form's footer, before Update.
              formActions={
                <>
                  {canDelete && (
                    <button
                      type="button"
                      className="button button--quiet button--danger"
                      onClick={() => void remove()}
                    >
                      Delete
                    </button>
                  )}
                  <button
                    type="button"
                    className="button button--quiet"
                    onClick={() => void requestClose()}
                  >
                    Cancel
                  </button>
                </>
              }
            />
          </ErrorBoundary>
        </>
      )}
    </dialog>
  );
}
type EditFormProps = Omit<EditDialogProps, "editing" | "onClose" | "onDeleted"> & {
  editing: Editing;
  onDirtyChange: (dirty: boolean) => void;
  // The dialog's own buttons, in the form's footer: Delete and Cancel.
  formActions: React.ReactNode;
};
function EditForm({
  book,
  shapesPromise,
  editing,
  onSaved,
  onDirtyChange,
  formActions,
}: EditFormProps) {
  // Doesn't suspend itself, see Person.
  const [contactPromise] = useState(() =>
    editing.merge ? mergeContacts(book, editing.merge) : readContact(book, editing.graph),
  );
  return (
    <Suspense fallback={<Waiting>Reading…</Waiting>}>
      {editing.merge && (
        <p className="notice merge-notice">
          Everything the {editing.merge.length} of them have is in one form now. Where they had
          something different that a person can only have one of, such as their name, keep the right
          one and remove the other. Saving keeps this person and removes the others.
        </p>
      )}
      <EditFormFields
        book={book}
        graph={editing.graph}
        isNew={editing.isNew}
        merge={editing.merge}
        shapesPromise={shapesPromise}
        contactPromise={contactPromise}
        onSaved={onSaved}
        onDirtyChange={onDirtyChange}
        formActions={formActions}
      />
    </Suspense>
  );
}
type ContactPromises = {
  shapesPromise: Promise<ContactShapes>;
  contactPromise: ReturnType<typeof readContact>;
};
type EditFormFieldsProps = ContactPromises & {
  book: AddressBook;
  graph: NamedNode;
  isNew: boolean;
  merge?: NamedNode[];
  onSaved: (graph: NamedNode) => void;
  onDirtyChange: (dirty: boolean) => void;
  formActions: React.ReactNode;
};
function EditFormFields({
  book,
  graph,
  isNew,
  merge,
  shapesPromise,
  contactPromise,
  onSaved,
  onDirtyChange,
  formActions,
}: EditFormFieldsProps) {
  const shapes = use(shapesPromise);
  const contact = use(contactPromise);
  const [error, setError] = useState<string>();
  if (shapes.formShapes.length === 0) return <MissingShape />;

  return (
    <>
      <ShaclRenderer
        mode="edit"
        shapesGraph={shapes.shapesGraph}
        nodeShapes={shapes.formShapes}
        dataGraph={contact.dataGraph}
        focusNode={contact.focusNode}
        enableLogicalBranchSwitching={false}
        enableWidgetSwitching={false}
        enableInterfaceLanguageSwitcher={false}
        enableImageResizing={false}
        formActions={formActions}
        onDirtyChange={onDirtyChange}
        onSubmit={async (result) => {
          setError(undefined);
          try {
            const quads = result.dataGraph.getQuads();
            // A new person's file is named after them, see saveNewContact.
            if (isNew) onSaved(await saveNewContact(book, shapes, graph, quads));
            else if (merge) {
              await saveMerged(book, merge, quads);
              onSaved(graph);
            } else {
              await saveContact(book, graph, quads);
              onSaved(graph);
            }
          } catch (error) {
            setError(String(error));
          }
        }}
      />
      {error && <p className="notice notice--error">{error}</p>}
    </>
  );
}
