import { Localized } from "@fluent/react";
import type { NamedNode } from "@rdfjs/types";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useCommit, useDataModel } from "../../data-model/dataModelContext.ts";
import { isOwn } from "../../data-model/editGraphs.ts";
import { createClassShape, profileShape } from "../../data-model/fromOntology.ts";
import type { Resource } from "../../data-model/rdf.ts";
import { termToSegment } from "../../data-model/segments.ts";
import { useVocabularies } from "../../data-model/vocabularies.ts";
import { subjectPath } from "../paths.ts";

// Makes a node shape in the data model that targets the class, and opens it once the edited data
// model is in place (as SpecialiseButton does). Only for a data model with shapes, and only while
// it has no shape of its own for the class: after that, its Properties tab adds to that one.
export function CreateShapeButton({ term }: { term: Resource }) {
  const dataModel = useDataModel();
  const vocabularies = useVocabularies();
  const commit = useCommit();
  const navigate = useNavigate();
  const [created, setCreated] = useState<NamedNode>();

  useEffect(() => {
    if (!created || !isOwn(dataModel, created)) return;
    setCreated(undefined);
    navigate(subjectPath("managed", "shape", termToSegment(created, dataModel)));
  }, [created, dataModel, navigate]);

  if (!vocabularies.shacl || term.termType !== "NamedNode" || profileShape(dataModel, term)) {
    return null;
  }

  const create = () => {
    const result = createClassShape(dataModel, term);
    setCreated(result.shape);
    commit(result.dataModel);
  };

  return (
    <Localized id="create-shape" attrs={{ title: true }}>
      <button type="button" className="st-button" onClick={create}>
        Create shape
      </button>
    </Localized>
  );
}
