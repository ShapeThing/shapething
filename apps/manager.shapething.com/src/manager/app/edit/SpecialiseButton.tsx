import { Localized, useLocalization } from "@fluent/react";
import type { NamedNode } from "@rdfjs/types";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useCommit, useDataModel } from "../../data-model/dataModelContext.ts";
import { importedReferences, isOwn } from "../../data-model/editGraphs.ts";
import type { Resource } from "../../data-model/rdf.ts";
import { termToSegment } from "../../data-model/segments.ts";
import { specialiseShape } from "../../data-model/specialise.ts";
import { ask } from "../Dialog.tsx";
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
  const { l10n } = useLocalization();
  const [copy, setCopy] = useState<NamedNode>();
  const blank = term.termType === "BlankNode";

  useEffect(() => {
    if (!copy || !isOwn(dataModel, copy)) return;
    setCopy(undefined);
    navigate(subjectPath("managed", "shape", termToSegment(copy, dataModel)));
  }, [copy, dataModel, navigate]);

  const specialise = async () => {
    if (term.termType !== "NamedNode") return;
    const references = importedReferences(dataModel, term);
    const yes = await ask({
      title: l10n.getString("specialise-title", { label: termLabel(term) }),
      text: [
        l10n.getString("specialise-description"),
        ...(references > 0 ? [l10n.getString("specialise-references", { count: references })] : []),
      ].join(" "),
      action: l10n.getString("specialise"),
    });
    if (!yes) return;
    const result = specialiseShape(dataModel, term);
    setCopy(result.copy);
    commit(result.dataModel);
  };

  // The .title explains why a blank node's button is disabled.
  return (
    <Localized id="specialise" attrs={{ title: blank }}>
      <button type="button" className="st-button" disabled={blank} onClick={specialise}>
        Specialise
      </button>
    </Localized>
  );
}
