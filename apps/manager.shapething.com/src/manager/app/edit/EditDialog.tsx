import { useLocalization } from "@fluent/react";
import type { Quad } from "@rdfjs/types";
import { ModalPresence, ShaclRenderer } from "@shapething/shacl-renderer";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useBlocker } from "react-router";
import { useDataModel } from "../../data-model/dataModelContext.ts";
import { commitEdit, editDataGraph, importedQuads } from "../../data-model/editGraphs.ts";
import { rdf } from "@shapething/shacl-renderer";
import type { DataModel } from "../../data-model/loadDataModel.ts";
import type { Resource } from "../../data-model/rdf.ts";
import { Dialog, DialogFormActions, useDialog } from "../Dialog.tsx";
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
  // Hidden as soon as the form is submitted, without waiting for the edited data model to load.
  const [submitted, setSubmitted] = useState(false);
  if (!open && submitted) setSubmitted(false);
  return (
    <ModalPresence>
      {open && !submitted && (
        <Dialog title={title} size="large" className="st-edit-dialog" onClose={onClose}>
          <EditForm
            {...form}
            onSubmit={(next, term) => {
              setSubmitted(true);
              onSubmit(next, term);
            }}
          />
        </Dialog>
      )}
    </ModalPresence>
  );
}

function EditForm({ term, startingQuads, isNew, fixedType, onSubmit, ...shape }: EditFormProps) {
  const dataModel = useDataModel();
  const { l10n } = useLocalization();
  const dialog = useDialog()!;
  useLeaveGuard(dialog);
  const rendererProps = useRendererProps(shape);
  // A link in the form opens the same page, but in a new tab: what is filled in here stays.
  const { resolveLink } = rendererProps;
  const linkInNewTab = useCallback(
    (href: string) => {
      const link = resolveLink(href);
      return link && { ...link, target: "_blank", rel: "noopener noreferrer", onClick: undefined };
    },
    [resolveLink],
  );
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
      resolveLink={linkInNewTab}
      mode="edit"
      dataGraph={dataGraph}
      readOnlyGraph={readOnlyGraph}
      focusNode={term}
      enableFocusNodeEditor={isNew}
      // Picking a value: through the filters of its shape, next to the values that match.
      enableFacetSearchForAutocomplete
      enableFacetOptionCounts
      onDirtyChange={dialog.setDirty}
      formActions={<DialogFormActions submit={l10n.getString(isNew ? "create" : "save")} />}
      onSubmit={(result) => {
        dialog.setDirty(false);
        onSubmit(commitEdit(dataModel, result.dataGraph), result.focusNode ?? term);
      }}
    />
  );
}

// The ways out of a form that are not its own buttons: Back, and leaving or reloading the page. Here
// and not in the dialog, as a router has one blocker at a time and a page has many closed dialogs.
function useLeaveGuard({ isDirty, mayDiscard }: NonNullable<ReturnType<typeof useDialog>>) {
  const blocker = useBlocker(isDirty);
  // Asked once for each time it is blocked, though the effect runs on.
  const asking = useRef(false);
  useEffect(() => {
    if (blocker.state !== "blocked" || asking.current) return;
    asking.current = true;
    void mayDiscard().then((yes) => {
      asking.current = false;
      if (yes) blocker.proceed();
      else blocker.reset();
    });
  }, [blocker, mayDiscard]);
  useEffect(() => {
    const onUnload = (event: BeforeUnloadEvent) => {
      if (isDirty()) event.preventDefault();
    };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, [isDirty]);
}

function typeQuads(term: Resource, quads: Quad[] = []): Quad[] {
  return quads.filter((quad) => quad.subject.equals(term) && quad.predicate.equals(rdf("type")));
}
