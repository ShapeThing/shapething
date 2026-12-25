import type { NamedNode, Term } from "@rdfjs/types";
import { Localized } from "@fluent/react";
import { localNameLabel, prefixedIri } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { useEffect, useState } from "react";
import { useDatasetLink } from "../owl/classLink.ts";
import { factory } from "../data-model/rdf.ts";
import { isPredicate, SUBJECT } from "./constructTable.ts";
import type { QueryResult } from "./runQuery.ts";

// Links for the IRIs among `terms` to their pages in the dataset. Until those are known, and without an
// answer, an IRI links to itself.
export function useTermLinks(
  terms: (Term | undefined)[],
  describe: QueryResult["describe"] | undefined,
): ReturnType<typeof useDatasetLink> {
  const [described, setDescribed] = useState<RdfStore>();
  const iris = new Map<string, NamedNode>();
  for (const term of terms) if (term?.termType === "NamedNode") iris.set(term.value, term);
  const key = [...iris.keys()].join(" ");
  useEffect(() => {
    if (!describe || !key) return;
    let current = true;
    describe([...iris.values()]).then(
      (store) => current && setDescribed(store),
      (error: unknown) => console.warn("[manager] No links for a query's results:", error),
    );
    return () => {
      current = false;
    };
    // `iris` follows from `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, describe]);
  return useDatasetLink(described);
}

// What a column is called: a variable by its name, a predicate short by the query's prefixes.
export const columnName = (column: string, prefixes: Record<string, string>): string =>
  isPredicate(column) ? (prefixedIri(factory.namedNode(column), prefixes) ?? column) : column;

// The heading of a column that was not given one: its name as words. `subject`: that of what the triples
// of a CONSTRUCT query are about.
export const headingOf = (column: string, subject: string): string =>
  column === SUBJECT
    ? subject
    : (localNameLabel(factory.namedNode(isPredicate(column) ? column : `urn:column#${column}`)) ??
      column);

export function ColumnName({
  column,
  prefixes,
}: {
  column: string;
  prefixes: Record<string, string>;
}) {
  if (column === SUBJECT) return <Localized id="column-subject" />;
  return <>{columnName(column, prefixes)}</>;
}

// An IRI a query found, linked to its page: by `label`, or else short by the query's prefixes.
export function IriLink({
  term,
  label,
  prefixes,
  resolveLink,
}: {
  term: NamedNode;
  label?: string;
  prefixes?: Record<string, string>;
  resolveLink: ReturnType<typeof useDatasetLink>;
}) {
  return (
    <a
      href={term.value}
      target="_blank"
      rel="noopener noreferrer"
      title={term.value}
      {...resolveLink(term.value)}
    >
      {label ?? prefixedIri(term, prefixes) ?? term.value}
    </a>
  );
}
