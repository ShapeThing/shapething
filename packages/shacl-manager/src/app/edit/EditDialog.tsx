import { Localized, LocalizationProvider, useLocalization } from "@fluent/react";
import type { Quad } from "@rdfjs/types";
import { ShaclRenderer } from "@shapething/shacl-renderer";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useDataModel } from "../../data-model/dataModelContext.ts";
import { commitEdit, editDataGraph, importedQuads } from "../../data-model/editGraphs.ts";
import { rdf } from "@shapething/shacl-renderer";
import type { DataModel } from "../../data-model/loadDataModel.ts";
import type { Resource } from "../../data-model/rdf.ts";
import { useRendererProps, type ShapeSource } from "../rendererProps.ts";

type EditFormProps = ShapeSource & {
  term: Resource;
  // A new node's starting triples, only committed when the form is submitted.
  startingQuads?: Quad[];
  // A new node gets an identifier field, so the minted IRI can be replaced.
  isNew?: boolean;
  onSubmit: (next: DataModel, term: Resource) => void;
  // Buttons in the form's footer, before the submit button, e.g. a Delete.
  formActions?: ReactNode;
};

type EditDialogProps = EditFormProps & {
  title: ReactNode;
  open: boolean;
  onClose: () => void;
};

// The form is only mounted while open: every opening starts from the data model as it is then.
export function EditDialog({ title, open, onClose, onSubmit, ...form }: EditDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  // Hidden as soon as the form is submitted, without waiting for the edited data model to load.
  const [submitted, setSubmitted] = useState(false);
  if (!open && submitted) setSubmitted(false);
  const shown = open && !submitted;

  // Closed by the cleanup too: a page left with its dialog open (e.g. after deleting its node from
  // the dialog) is hidden in an <Activity> (KeepAliveOutlet), which runs the cleanup but no render
  // that could close it - and an open modal dialog would keep the rest of the manager inert.
  const closingItself = useRef(false);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!shown || !dialog) return;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (!dialog.open) return;
      closingItself.current = true;
      dialog.close();
    };
  }, [shown]);

  return (
    <dialog
      ref={dialogRef}
      className="st-modal st-modal--large st-edit-dialog"
      // The renderer's own modals are <dialog>s too, and their close events bubble up to here.
      onClose={(event) => {
        if (event.target !== dialogRef.current) return;
        if (closingItself.current) closingItself.current = false;
        else if (shown) onClose();
      }}
    >
      <div className="st-modal__content">
        <header className="st-modal__header">
          <h2 className="st-modal__title">{title}</h2>
          <Localized id="close" attrs={{ "aria-label": true }}>
            <button type="button" className="st-icon-button" onClick={onClose}>
              ✕
            </button>
          </Localized>
        </header>
        {shown && (
          <EditForm
            {...form}
            onSubmit={(next, term) => {
              setSubmitted(true);
              onSubmit(next, term);
            }}
          />
        )}
      </div>
    </dialog>
  );
}

function EditForm({ term, startingQuads, isNew, onSubmit, formActions, ...shape }: EditFormProps) {
  const dataModel = useDataModel();
  const rendererProps = useRendererProps(shape);
  const [dataGraph] = useState(() => editDataGraph(dataModel, startingQuads));
  // A new node's type is what it is being created as: shown, not removable.
  const [readOnlyGraph] = useState(() =>
    importedQuads(dataModel, isNew ? typeQuads(term, startingQuads) : []),
  );
  // The renderer shows its form actions inside its own LocalizationProvider, which has the
  // renderer's messages, not the manager's.
  const { l10n } = useLocalization();

  return (
    <ShaclRenderer
      {...rendererProps}
      mode="edit"
      dataGraph={dataGraph}
      readOnlyGraph={readOnlyGraph}
      focusNode={term}
      enableFocusNodeEditor={isNew}
      formActions={
        formActions && <LocalizationProvider l10n={l10n}>{formActions}</LocalizationProvider>
      }
      onSubmit={(result) =>
        onSubmit(commitEdit(dataModel, result.dataGraph), result.focusNode ?? term)
      }
    />
  );
}

function typeQuads(term: Resource, quads: Quad[] = []): Quad[] {
  return quads.filter((quad) => quad.subject.equals(term) && quad.predicate.equals(rdf("type")));
}
