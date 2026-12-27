import { rdfs, Tooltip } from "@shapething/shacl-renderer";
import type { Literal } from "@rdfjs/types";
import { use, type MouseEvent } from "react";
import { useHref, useNavigate } from "react-router";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { factory } from "../data-model/rdf.ts";
import { prefixDefinitions } from "../data-model/prefixDefinition.ts";
import { hostGraphLink, opensElsewhere } from "../owl/classLink.ts";
import { GraphLinkContext } from "./graphLink.ts";
import type { Mark } from "./navigation/navigation.ts";
import { prefixPath } from "./paths.ts";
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

type Definition = { href: string; onClick: (event: MouseEvent) => void };

// The page of the graph that says what the prefix stands for, with that highlighted: this graph's
// own, or that of an import the host has too. Undefined when none of them says so.
function useDefinition({ label, title }: Mark): Definition | undefined {
  const dataModel = useDataModel();
  const graphLink = use(GraphLinkContext);
  const navigate = useNavigate();
  const page = prefixPath(label);
  const href = useHref(page);
  for (const graph of prefixDefinitions(dataModel, label, title)) {
    if (graph.equals(dataModel.dataModelIRI)) {
      const onClick = (event: MouseEvent) => {
        if (opensElsewhere(event)) return;
        event.preventDefault();
        void navigate(page);
      };
      return { href, onClick };
    }
    const link = graphLink && hostGraphLink(graph.value, graphLink, title, page);
    if (link) return link;
  }
  return undefined;
}

// A prefix chip (a row's in the tree, a heading's), its tooltip the vocabulary's label and IRI. It
// opens where the prefix is defined. `link`: as a link of its own; without it the chip is in one, a
// row's, and only takes a plain click from it.
export function PrefixChip({ mark, own, link }: { mark: Mark; own: boolean; link?: boolean }) {
  const dataModel = useDataModel();
  const bestByLanguage = useBestByLanguage();
  const definition = useDefinition(mark);
  const label = bestByLanguage(labelsOf(mark.title, dataModel))?.value;
  const className = [
    "st-tree__source",
    own && "st-tree__source--own",
    definition && "st-tree__source--link",
  ]
    .filter(Boolean)
    .join(" ");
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
      {link && definition ? (
        <a className={className} href={definition.href} onClick={definition.onClick}>
          {mark.label}
        </a>
      ) : (
        <span
          className={className}
          onClick={
            definition &&
            ((event) => {
              if (opensElsewhere(event)) return;
              event.stopPropagation();
              definition.onClick(event);
            })
          }
        >
          {mark.label}
        </span>
      )}
    </Tooltip>
  );
}
