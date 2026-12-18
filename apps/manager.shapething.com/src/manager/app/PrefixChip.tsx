import { rdfs, Tooltip } from "@shapething/shacl-renderer";
import type { Literal } from "@rdfjs/types";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { factory } from "../data-model/rdf.ts";
import type { Mark } from "./navigation/navigation.ts";
import { useBestByLanguage } from "./termLabel.ts";

// What a vocabulary calls itself: on its namespace, or its ontology (the namespace without its
// trailing # or /).
const labelPredicates = [
  rdfs("label"),
  factory.namedNode("http://purl.org/dc/terms/title"),
  factory.namedNode("http://purl.org/dc/elements/1.1/title"),
  factory.namedNode("http://www.w3.org/2004/02/skos/core#prefLabel"),
];

function labelsOf(iri: string, { store }: DataModel): Literal[] {
  const subjects = [...new Set([iri, iri.replace(/[#/]+$/, "")])].map((value) =>
    factory.namedNode(value),
  );
  for (const predicate of labelPredicates) {
    const literals = subjects.flatMap((subject) =>
      store
        .getQuads(subject, predicate)
        .map((quad) => quad.object)
        .filter((object): object is Literal => object.termType === "Literal"),
    );
    if (literals.length > 0) return literals;
  }
  return [];
}

// A prefix chip (a row's in the tree, a heading's), its tooltip the vocabulary's label and IRI.
export function PrefixChip({ mark, own }: { mark: Mark; own: boolean }) {
  const dataModel = useDataModel();
  const bestByLanguage = useBestByLanguage();
  const label = bestByLanguage(labelsOf(mark.title, dataModel))?.value;
  return (
    <Tooltip
      bare
      enabled
      placement="bottom"
      className="st-prefix-chip"
      tip={
        <>
          {label && <p className="st-prefix-chip__label">{label}</p>}
          <p className="st-prefix-chip__iri">{mark.title}</p>
        </>
      }
    >
      <span className={`st-tree__source${own ? " st-tree__source--own" : ""}`}>{mark.label}</span>
    </Tooltip>
  );
}
