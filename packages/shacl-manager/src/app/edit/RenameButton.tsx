import { Localized } from "@fluent/react";
import type { NamedNode } from "@rdfjs/types";
import { prefixedIri } from "@shapething/shacl-renderer";
import { useEffect, useId, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { useCommit, useDataModel } from "../../data-model/dataModelContext.ts";
import {
  importedReferences,
  isImported,
  isOwn,
  isUsed,
  renameNode,
} from "../../data-model/editGraphs.ts";
import { segmentToIri } from "../../data-model/prefixes.ts";
import { termToSegment } from "../../data-model/segments.ts";

// The new IRI as typed: a prefixed name with one of the data model's prefixes, or a full IRI.
function parseIri(text: string, prefixes: Record<string, string>): NamedNode | undefined {
  const value = text.trim();
  if (!value || /\s/.test(value)) return undefined;
  // "ex:Thing" would parse as a URL with the scheme "ex": a prefix the data model doesn't have.
  const colon = value.indexOf(":");
  const full = value.includes("://") || /^urn:/i.test(value);
  if (!full && !(colon >= 0 && Object.hasOwn(prefixes, value.slice(0, colon)))) return undefined;
  const iri = segmentToIri(value, prefixes);
  return URL.canParse(iri.value) ? iri : undefined;
}

// Gives a node of the data model's own graph another IRI, everywhere that graph uses it. Not for a
// node an import says something about too: that would split it in two. Its page moves along, once
// the edited data model is in place (as for DeleteButton).
export function RenameButton({ term }: { term: NamedNode }) {
  const dataModel = useDataModel();
  const commit = useCommit();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [text, setText] = useState("");
  const [renamed, setRenamed] = useState<{ from: string; to: NamedNode }>();

  useEffect(() => {
    if (!renamed || !isOwn(dataModel, renamed.to)) return;
    const to = termToSegment(renamed.to, dataModel);
    setRenamed(undefined);
    navigate(pathname.replace(`/${renamed.from}`, `/${to}`), { replace: true });
  }, [renamed, dataModel, pathname, navigate]);

  if (!isOwn(dataModel, term)) return null;
  const imported = isImported(dataModel, term);
  const references = importedReferences(dataModel, term);

  const iri = parseIri(text, dataModel.prefixes);
  const error = !text.trim()
    ? undefined
    : !iri
      ? "rename-invalid"
      : iri.equals(term)
        ? undefined
        : isUsed(dataModel, iri)
          ? "rename-taken"
          : undefined;
  const ready = !!iri && !iri.equals(term) && !error;

  const open = () => {
    setText(prefixedIri(term, dataModel.prefixes) ?? term.value);
    dialog.current?.showModal();
  };

  const rename = () => {
    if (!iri || !ready) return;
    dialog.current?.close();
    setRenamed({ from: termToSegment(term, dataModel), to: iri });
    commit(renameNode(dataModel, term, iri));
  };

  // The .title explains why the button is disabled.
  return (
    <>
      <Localized id="rename" attrs={{ title: imported }}>
        <button type="button" className="st-button" disabled={imported} onClick={open}>
          Rename
        </button>
      </Localized>
      {/* No <form>: inside an edit form (see EditDialog) its submit would bubble up to the
          renderer's form and save the edit. */}
      <dialog ref={dialog} className="st-modal st-confirm">
        <div className="st-modal__content">
          <header className="st-modal__header">
            <h2 className="st-modal__title">
              <Localized id="rename-title" />
            </h2>
          </header>
          <label htmlFor={`${id}-iri`}>
            <Localized id="rename-label" />
          </label>
          <input
            id={`${id}-iri`}
            className="st-manager__filter-input st-rename__input"
            value={text}
            autoFocus
            spellCheck={false}
            aria-invalid={!!error}
            aria-describedby={`${id}-help`}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              rename();
            }}
          />
          <p id={`${id}-help`} className={error ? "st-rename__error" : "st-rename__help"}>
            {error ? (
              <Localized id={error} />
            ) : iri && !iri.equals(term) ? (
              iri.value
            ) : (
              <Localized id="rename-help" />
            )}
          </p>
          {references > 0 && (
            <p>
              <Localized id="rename-imported-references" vars={{ count: references }} />
            </p>
          )}
          <footer className="st-confirm__actions">
            <button type="button" className="st-button" onClick={() => dialog.current?.close()}>
              <Localized id="cancel" />
            </button>
            <button
              type="button"
              className="st-button st-button--primary"
              disabled={!ready}
              onClick={rename}
            >
              <Localized id="rename" />
            </button>
          </footer>
        </div>
      </dialog>
    </>
  );
}
