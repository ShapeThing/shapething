import { Localized } from "@fluent/react";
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
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <path d="M18 6l-12 12" />
                <path d="M6 6l12 12" />
              </svg>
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

function EditForm({ term, startingQuads, isNew, fixedType, onSubmit, ...shape }: EditFormProps) {
  const dataModel = useDataModel();
  const rendererProps = useRendererProps(shape);
  const [dataGraph] = useState(() => editDataGraph(dataModel, startingQuads));
  // A new node's type is what it is being created as, and a kind with a fixed type keeps it:
  // shown, not removable.
  const [readOnlyGraph] = useState(() =>
    importedQuads(
      dataModel,
      isNew
        ? typeQuads(term, startingQuads)
        : fixedType
          ? dataModel.store.getQuads(term, rdf("type"), null, dataModel.dataModelIRI)
          : [],
    ),
  );

  return (
    <ShaclRenderer
      {...rendererProps}
      mode="edit"
      dataGraph={dataGraph}
      readOnlyGraph={readOnlyGraph}
      focusNode={term}
      enableFocusNodeEditor={isNew}
      // Picking a value: through the filters of its shape, next to the values that match.
      enableFacetSearchForAutocomplete
      enableFacetOptionCounts
      onSubmit={(result) =>
        onSubmit(commitEdit(dataModel, result.dataGraph), result.focusNode ?? term)
      }
    />
  );
}

function typeQuads(term: Resource, quads: Quad[] = []): Quad[] {
  return quads.filter((quad) => quad.subject.equals(term) && quad.predicate.equals(rdf("type")));
}
