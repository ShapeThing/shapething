import { Localized } from "@fluent/react";
import { domainIncludes } from "../data-model/vocabularyConventions.ts";
import { rdf, rdfs } from "@shapething/shacl-renderer";
import { createContext, use, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import { SaveContext, useDataModel } from "../data-model/dataModelContext.ts";
import { isImported, isOwn } from "../data-model/editGraphs.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { factory, type Resource } from "../data-model/rdf.ts";
import { useVisit } from "./KeepAliveOutlet.tsx";
import { NAMED_GRAPH_PATH, usePerspective, type Perspective } from "./paths.ts";
import { useTermParam } from "./useTermParam.ts";

// What makes a class of the ontology one, without the class being described itself.
const classPredicates = [
  rdfs("subClassOf"),
  rdfs("domain"),
  ...domainIncludes.map((iri) => factory.namedNode(iri)),
];

// Whether there is anything to show on a term's page: something described, in the data model or an
// import. A class can do with less: in Knowledge a superclass or a property's domain, in Shapes
// whatever points to it, such as a shape's sh:targetClass. Never only its instances: those are
// left behind when a class is deleted.
export function isFound(
  dataModel: DataModel,
  term: Resource,
  param: string,
  perspective: Perspective | undefined,
): boolean {
  if (isOwn(dataModel, term) || isImported(dataModel, term)) return true;
  const { store } = dataModel;
  if (param === "class" && perspective === "knowledge") {
    return classPredicates.some((predicate) => store.countQuads(null, predicate, term, null) > 0);
  }
  // A group is one as soon as a property is put in it.
  if (param !== "class" && param !== "group") return false;
  return store
    .getQuads(null, null, term, null)
    .some(({ predicate }) => !predicate.equals(rdf("type")));
}

// Keeps the page while its term goes: for a button on it that deletes or renames the term, and
// opens another page itself once that is done. `leaving`: also for the pages in that page, such as a
// class's Meta tab.
const LeaveContext = createContext<{ leaving: boolean; leave: () => void }>({
  leaving: false,
  leave: () => {},
});
export const useLeave = () => use(LeaveContext).leave;

// The page of the term a route parameter names, or that there is none (anymore): an old link, or a
// term deleted, renamed or discarded while its page was open.
export function Found({ param, children }: { param: string; children: ReactNode }) {
  const segment = useParams()[param] ?? "";
  const dataModel = useDataModel();
  const term = useTermParam(param);
  const perspective = usePerspective();
  // A new term's page opens before the edit that adds it is in place.
  const { updating } = use(SaveContext);
  // Only for this showing of the page: Back to it afterwards finds nothing.
  const showing = `${useVisit()} ${segment}`;
  const [left, setLeft] = useState<string>();
  const around = use(LeaveContext);
  const leaving = around.leaving || left === showing;

  const found = term !== undefined && isFound(dataModel, term, param, perspective);
  if (!found && !updating && !leaving) {
    return <NotFound iri={term?.termType === "NamedNode" ? term.value : undefined} />;
  }
  return <LeaveContext value={{ leaving, leave: () => setLeft(showing) }}>{children}</LeaveContext>;
}

// `iri`: what the page would be about. Without it, the address itself leads nowhere.
export function NotFound({ iri }: { iri?: string }) {
  return (
    <section className="st-not-found">
      <h2>
        <Localized id="not-found-title" />
      </h2>
      <p>
        <Localized id={iri ? "not-found-term" : "not-found-page"} />
      </p>
      {iri && <p className="st-not-found__iri">{iri}</p>}
      <Link className="st-button" to={NAMED_GRAPH_PATH}>
        <Localized id="not-found-start" />
      </Link>
    </section>
  );
}
