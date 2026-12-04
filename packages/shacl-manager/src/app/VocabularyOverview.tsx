import { Localized } from "@fluent/react";
import type { NamedNode, Term } from "@rdfjs/types";
import { owl, rdf, rdfs, sh } from "@shapething/shacl-renderer";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { termKey } from "../data-model/rdf.ts";
import { originPath, origins, type Perspective } from "./paths.ts";
import { FilterLink, originFilters } from "./sidebarFilters.tsx";
import "./originIntro.css";

// What a vocabulary's page counts, per origin: the subjects typed one of `types`, or the objects
// of `predicate` (property shapes, which are often untyped).
type Kind = { label: string; types?: Term[]; predicate?: Term };

const vocabularies: Record<
  Perspective,
  { title: string; heading: string; text: string; kinds: Kind[] }
> = {
  shapes: {
    title: "perspective-shapes",
    heading: "intro-shapes-heading",
    text: "intro-shapes",
    kinds: [
      { label: "overview-node-shapes", types: [sh("NodeShape")] },
      { label: "overview-property-shapes", predicate: sh("property") },
      { label: "overview-property-groups", types: [sh("PropertyGroup")] },
    ],
  },
  knowledge: {
    title: "perspective-knowledge",
    heading: "intro-knowledge-heading",
    text: "intro-knowledge",
    kinds: [
      { label: "overview-classes", types: [owl("Class"), rdfs("Class")] },
      {
        label: "overview-properties",
        types: [
          owl("ObjectProperty"),
          owl("DatatypeProperty"),
          owl("AnnotationProperty"),
          rdf("Property"),
        ],
      },
    ],
  },
};

// How many distinct terms of a kind the graphs hold.
function count({ store }: DataModel, kind: Kind, graphs: NamedNode[]): number {
  const terms = new Set<string>();
  for (const graph of graphs) {
    for (const type of kind.types ?? []) {
      for (const quad of store.getQuads(null, rdf("type"), type, graph)) {
        terms.add(termKey(quad.subject));
      }
    }
    if (kind.predicate) {
      for (const quad of store.getQuads(null, kind.predicate, null, graph)) {
        terms.add(termKey(quad.object));
      }
    }
  }
  return terms.size;
}

// A vocabulary's own page (Shapes for SHACL, Knowledge for OWL): what it is, and how much of it the
// data model has.
export function VocabularyOverview({ perspective }: { perspective: Perspective }) {
  const { title, heading, text } = vocabularies[perspective];

  return (
    <section className="st-section">
      <h2>
        <Localized id={title} />
      </h2>
      <div className="st-origin-intro">
        <h3>
          <Localized id={heading} />
        </h3>
        <p>
          <Localized id={text} />
        </p>
        <VocabularyCounts perspective={perspective} />
      </div>
    </section>
  );
}

// How many of each of a vocabulary's kinds the data model has, its own and imported, each origin
// leading to its part of the manager.
export function VocabularyCounts({ perspective }: { perspective: Perspective }) {
  const dataModel = useDataModel();
  const { kinds } = vocabularies[perspective];
  const graphs = { managed: [dataModel.dataModelIRI], imported: dataModel.importedGraphIRIs };

  return (
    <table className="st-overview">
      <thead>
        <tr>
          <th />
          {origins.map((origin) => (
            <th key={origin.path} scope="col">
              <FilterLink
                to={originPath(perspective, origin.path)}
                filters={originFilters(perspective, origin.path)}
              >
                <Localized id={origin.label} />
              </FilterLink>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {kinds.map((kind) => (
          <tr key={kind.label}>
            <th scope="row">
              <Localized id={kind.label} />
            </th>
            {origins.map((origin) => (
              <td key={origin.path}>{count(dataModel, kind, graphs[origin.path])}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
