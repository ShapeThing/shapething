import { Localized } from "@fluent/react";
import { owl, rdf, rdfs, sh } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { Link, useLocation } from "react-router";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { useVocabularies } from "../data-model/vocabularies.ts";
import type { Resource } from "../data-model/rdf.ts";
import { termToSegment } from "../data-model/segments.ts";
import { placementOf } from "./navigation/navigation.ts";
import { classPath, subjectPath } from "./paths.ts";
import { useTermParam } from "./useTermParam.ts";
import { vocabularyClass } from "./vocabulary.ts";

// A class that is a node shape too, the same IRI: it has a page in both perspectives.
export function isClassAndShape(store: RdfStore, term: Resource): boolean {
  const typed = (type: Resource) => store.countQuads(term, rdf("type"), type, null) > 0;
  return typed(sh("NodeShape")) && (typed(owl("Class")) || typed(rdfs("Class")));
}

// Tabs both pages share; any other tab opens the other page on its Meta tab.
const shared = new Set(["meta", "properties"]);

// Above the subject's tabs, for a class that is a shape too: its class page (Knowledge) and its
// shape page (Shapes), each in the origin it is declared in. Nothing for anything else, nor when the
// data model is only one of an owl:Ontology and a sh:ShapesGraph.
export function PerspectiveTabs({ param }: { param: string }) {
  const dataModel = useDataModel();
  const vocabularies = useVocabularies();
  const term = useTermParam(param);
  const { pathname } = useLocation();
  if (!vocabularies.owl || !vocabularies.shacl) return null;
  if (!term || !isClassAndShape(dataModel.store, term)) return null;

  const segment = termToSegment(term, dataModel);
  const origin = placementOf(dataModel, term).origin ?? "imported";
  const knowledge = classPath(origin, segment);
  const shapes = subjectPath(origin, "shape", segment);
  // Only on the class's own page and the shape's own page, not on a SHACL class/:class page.
  const current = [knowledge, shapes].find(
    (base) => pathname === base || pathname.startsWith(`${base}/`),
  );
  if (!current) return null;

  const tab = pathname.slice(current.length + 1).split("/")[0];
  const keep = shared.has(tab) ? `/${tab}` : "";

  return (
    <Localized id="perspective" attrs={{ "aria-label": true }}>
      <nav className="st-section__tabs st-perspective-tabs">
        {(
          [
            { base: knowledge, label: "perspective-knowledge", vocabulary: "owl" },
            { base: shapes, label: "perspective-shapes", vocabulary: "shacl" },
          ] as const
        ).map(({ base, label, vocabulary }) => (
          <Link
            key={label}
            to={base === current ? pathname : `${base}${keep}`}
            className={vocabularyClass(undefined, vocabulary)}
            aria-current={base === current ? "page" : undefined}
          >
            <Localized id={label} />
          </Link>
        ))}
      </nav>
    </Localized>
  );
}
