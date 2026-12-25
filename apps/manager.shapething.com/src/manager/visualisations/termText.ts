import type { NamedNode, Term } from "@rdfjs/types";
import type { BCP47 } from "@shapething/shacl-renderer";
import { RdfStore } from "rdf-stores";
import { use, useEffect, useMemo, useState } from "react";
import { LanguagesContext } from "../app/termLabel.ts";
import type { Resource } from "../data-model/rdf.ts";
import { InterfaceLanguageContext } from "../l10n/L10nProvider.tsx";
import { labelsIn } from "./labelFunction.ts";
import type { QueryResult } from "./runQuery.ts";
import { formatTime, timeOf } from "./timeSeriesData.ts";

// What a value a query found reads as in a visualisation.
export type TextOf = (term: Term) => string;

// A thing by its label in `store`, as st:label has it, and a date as `language` writes it.
export function textsIn(store: RdfStore, languages: BCP47[], language: string): TextOf {
  const labelOf = labelsIn(store, languages);
  return (term) => {
    if (term.termType === "NamedNode" || term.termType === "BlankNode") {
      return labelOf(term as Resource);
    }
    const time = timeOf(term);
    return time ? formatTime(time.at, time.precision, language) : term.value;
  };
}

const nothing = RdfStore.createDefault();

// The texts of the values of a visualisation. `ready` once it is known what the things among `terms` are
// called: before that they would show by their IRI for a moment.
export function useTexts(
  terms: Term[],
  describe: QueryResult["describe"] | undefined,
): { textOf: TextOf; ready: boolean } {
  const languages = use(LanguagesContext);
  const language = use(InterfaceLanguageContext);
  const [described, setDescribed] = useState<RdfStore>();
  const iris = new Map<string, NamedNode>();
  for (const term of terms) if (term.termType === "NamedNode") iris.set(term.value, term);
  const key = [...iris.keys()].join(" ");
  useEffect(() => {
    if (!describe || !key) return;
    let current = true;
    describe([...iris.values()]).then(
      (store) => current && setDescribed(store),
      (error: unknown) => {
        console.warn("[manager] No labels for a query's results:", error);
        if (current) setDescribed(nothing);
      },
    );
    return () => {
      current = false;
    };
    // `iris` follows from `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, describe]);
  const languagesKey = languages.join(" ");
  const textOf = useMemo(
    () => textsIn(described ?? nothing, languages, language),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [described, languagesKey, language],
  );
  return { textOf, ready: !key || described !== undefined };
}
