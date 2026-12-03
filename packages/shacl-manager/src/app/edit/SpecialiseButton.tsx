import { Localized } from "@fluent/react";
import type { NamedNode } from "@rdfjs/types";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { useCommit, useDataModel } from "../../data-model/dataModelContext.ts";
import { importedReferences, isOwn } from "../../data-model/editGraphs.ts";
import type { Resource } from "../../data-model/rdf.ts";
import { termToSegment } from "../../data-model/segments.ts";
import { specialiseShape } from "../../data-model/specialise.ts";
import { subjectPath } from "../paths.ts";
import { useTermLabel } from "../termLabel.ts";

// Replaces an imported shape with an editable copy in the data model's own graph, after asking,
// and opens the copy once the edited data model is in place (as DeleteButton goes up). A blank
// node from an import has no name the deactivation could use once saved.
export function SpecialiseButton({ term }: { term: Resource }) {
  const dataModel = useDataModel();
  const commit = useCommit();
  const navigate = useNavigate();
  const termLabel = useTermLabel();
  const dialog = useRef<HTMLDialogElement>(null);
  const [copy, setCopy] = useState<NamedNode>();
  const blank = term.termType === "BlankNode";

  useEffect(() => {
    if (!copy || !isOwn(dataModel, copy)) return;
    setCopy(undefined);
    navigate(subjectPath("managed", "shape", termToSegment(copy, dataModel)));
  }, [copy, dataModel, navigate]);

  const specialise = () => {
    if (term.termType !== "NamedNode") return;
    dialog.current?.close();
    const result = specialiseShape(dataModel, term);
    setCopy(result.copy);
    commit(result.dataModel);
  };
  const references = importedReferences(dataModel, term);

  // The .title explains why a blank node's button is disabled.
  return (
    <>
      <Localized id="specialise" attrs={{ title: blank }}>
        <button
          type="button"
          className="st-button"
          disabled={blank}
          onClick={() => dialog.current?.showModal()}
        >
          Specialise
        </button>
      </Localized>
      <dialog ref={dialog} className="st-modal st-confirm">
        <div className="st-modal__content">
          <header className="st-modal__header">
            <h2 className="st-modal__title">
              <Localized id="specialise-title" vars={{ label: termLabel(term) }} />
            </h2>
          </header>
          <p>
            <Localized id="specialise-description" />
          </p>
          {references > 0 && (
            <p>
              <Localized id="specialise-references" vars={{ count: references }} />
            </p>
          )}
          <footer className="st-confirm__actions">
            <button
              type="button"
              className="st-button"
              autoFocus
              onClick={() => dialog.current?.close()}
            >
              <Localized id="cancel" />
            </button>
            <button type="button" className="st-button st-button--primary" onClick={specialise}>
              <Localized id="specialise" />
            </button>
          </footer>
        </div>
      </dialog>
    </>
  );
}
