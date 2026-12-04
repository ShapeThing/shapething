import { Localized } from "@fluent/react";
import { Link } from "react-router";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { useVocabularies } from "../data-model/vocabularies.ts";
import { DATA_MODEL_PATH } from "./DataModelPage.tsx";
import { useTermLabel } from "./termLabel.ts";
import { FilterLink, perspectiveFilters } from "./sidebarFilters.tsx";
import { VocabularyCounts } from "./VocabularyOverview.tsx";
import "./originIntro.css";

// The manager's start page: the data model, what a data model is, and how much of each vocabulary
// it has, each leading to that vocabulary's page. One it is not yet (an untyped data model) is
// left out, with a word on how to make it one.
export function DataModelOverview() {
  const { dataModelIRI } = useDataModel();
  const termLabel = useTermLabel();
  const { owl, shacl } = useVocabularies();

  return (
    <section className="st-section">
      <h2>{termLabel(dataModelIRI)}</h2>
      <div className="st-origin-intro">
        <p className="st-overview__iri">{dataModelIRI.value}</p>
        <h3>
          <Localized id="intro-data-model-heading" />
        </h3>
        <p>
          <Localized id="intro-data-model" />
        </p>
        <p>
          <Link to={DATA_MODEL_PATH}>
            <Localized id="data-model-details" />
          </Link>
        </p>
        {shacl && (
          <>
            <h3>
              <FilterLink to="/shapes" filters={perspectiveFilters.shapes}>
                <Localized id="perspective-shapes" />
              </FilterLink>
            </h3>
            <VocabularyCounts perspective="shapes" />
          </>
        )}
        {owl && (
          <>
            <h3>
              <FilterLink to="/knowledge" filters={perspectiveFilters.knowledge}>
                <Localized id="perspective-knowledge" />
              </FilterLink>
            </h3>
            <VocabularyCounts perspective="knowledge" />
          </>
        )}
        {!owl && !shacl && (
          <Localized id="intro-data-model-untyped" elems={{ link: <Link to={DATA_MODEL_PATH} /> }}>
            <p />
          </Localized>
        )}
      </div>
    </section>
  );
}
