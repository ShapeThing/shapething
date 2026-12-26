import { Localized } from "@fluent/react";
import type { NamedNode, Quad } from "@rdfjs/types";
import { rdf } from "@shapething/shacl-renderer";
import { useRef, useState } from "react";
import { Link } from "react-router";
import { useCommit, useDataModel } from "../../data-model/dataModelContext.ts";
import { mintIri } from "../../data-model/editGraphs.ts";
import type { DataModel } from "../../data-model/loadDataModel.ts";
import { factory, type Resource } from "../../data-model/rdf.ts";
import { termToSegment } from "../../data-model/segments.ts";
import type { ShapeSource } from "../rendererProps.ts";
import { TypeMark } from "../SubjectHeading.tsx";
import { EditDialog } from "./EditDialog.tsx";
import { NEW } from "./routes.ts";
import { useRouteDialog } from "./useRouteDialog.ts";
import "./createButton.css";

// Something that can be made: its form, and where that is.
export type Creatable = ShapeSource & {
  // The message id of the button's text, also the dialog's title, e.g. new-class.
  label: string;
  vars?: Record<string, string>;
  // Its name among other types, and what it is for: message ids, or a name as it is.
  name?: string | { text: string };
  description?: string;
  // The first word of the minted IRI's local name.
  kind: string;
  type: NamedNode;
  // Triples tying the new node to its parent, for a node that only exists through one.
  links?: (node: NamedNode) => Quad[];
  // The create route, and where closing it leads when it was opened by a link or a reload.
  path?: string;
  back?: string;
  // The new node's page, from its URL segment.
  to: (segment: string) => string;
};

// The New button of a list. For one type it opens its form; for several, a dialog to pick one in, so the
// button takes the same room however many there are.
export function CreateButton({ types }: { types: Creatable[] }) {
  return (
    <>
      <NewButton types={types} />
      <CreateDialogs types={types} />
    </>
  );
}

// The button without the forms it opens, for a second one of the same types: their forms open by the
// URL, so they are in the page once (CreateDialogs).
export function NewButton({ types }: { types: Creatable[] }) {
  const [only] = types;
  return types.length > 1 ? <TypePicker types={types} /> : only && <CreateLink {...only} />;
}

export function CreateDialogs({ types }: { types: Creatable[] }) {
  return types.map((type) => <CreateDialog key={type.path ?? NEW} {...type} />);
}

function CreateLink({ label, vars, path = NEW, back }: Creatable) {
  const { link } = useRouteDialog(path, back);
  return (
    <Link className="st-button st-button-small" {...link}>
      <Localized id={label} vars={vars} />
    </Link>
  );
}

function TypePicker({ types }: { types: Creatable[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current?.close();
  return (
    <>
      <button
        type="button"
        className="st-button st-button-small"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <Localized id="new" />
      </button>
      <dialog ref={dialog} className="st-modal st-confirm st-new-type">
        <div className="st-modal__content">
          <header className="st-modal__header">
            <h2 className="st-modal__title">
              <Localized id="new-title" />
            </h2>
            <Localized id="close" attrs={{ "aria-label": true }}>
              <button type="button" className="st-icon-button" onClick={close}>
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  <path d="M18 6l-12 12" />
                  <path d="M6 6l12 12" />
                </svg>
              </button>
            </Localized>
          </header>
          <ul>
            {types.map((type) => (
              <li key={type.path ?? NEW}>
                <TypeOption {...type} onPick={close} />
              </li>
            ))}
          </ul>
        </div>
      </dialog>
    </>
  );
}

function TypeOption({
  label,
  vars,
  name = label,
  description,
  type,
  path = NEW,
  back,
  onPick,
}: Creatable & { onPick: () => void }) {
  const { link } = useRouteDialog(path, back);
  return (
    <Link {...link} onClick={onPick}>
      <TypeMark type={type} />
      <span className="st-new-type__name">
        {typeof name === "string" ? <Localized id={name} vars={vars} /> : name.text}
      </span>
      {description && (
        <span className="st-new-type__description">
          <Localized id={description} />
        </span>
      )}
    </Link>
  );
}

// Open while the URL is the type's create route, however it was reached.
function CreateDialog({
  label,
  vars,
  kind,
  type,
  links,
  path = NEW,
  back,
  to,
  name: _name,
  description: _description,
  ...shape
}: Creatable) {
  const dialog = useRouteDialog(path, back);
  const dataModel = useDataModel();
  const commit = useCommit();

  // A fresh IRI every time the create route opens.
  const [node, setNode] = useState<NamedNode>();
  if (dialog.open && !node) setNode(mintIri(dataModel, kind));
  if (!dialog.open && node) setNode(undefined);

  const onSubmit = (next: DataModel, created: Resource) => {
    commit(next);
    dialog.leaveTo(to(termToSegment(created, next)));
  };

  return (
    node && (
      <EditDialog
        {...shape}
        title={<Localized id={label} vars={vars} />}
        open={dialog.open}
        onClose={dialog.close}
        term={node}
        startingQuads={[factory.quad(node, rdf("type"), type), ...(links?.(node) ?? [])]}
        isNew
        onSubmit={onSubmit}
      />
    )
  );
}
