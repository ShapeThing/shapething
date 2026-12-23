import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import type { NamedNode, Quad_Subject, Term } from "@rdfjs/types";
import { Localized } from "@fluent/react";
import { Loading } from "@/helpers/icons.tsx";
import { rdf, sh } from "@/helpers/namespaces.ts";
import Modal from "@/outputs/render/components/Modal/index.tsx";
import Teaser from "@/outputs/render/components/Teaser/index.tsx";
import CreateOptionLabel from "@/outputs/render/components/CreateOptionLabel/index.tsx";
import ShaclRenderer from "@/outputs/render/render.tsx";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import { useContentLanguage } from "@/outputs/render/hooks/useContentLanguage.tsx";
import { useInterfaceLanguage } from "@/outputs/render/hooks/useInterfaceLanguage.tsx";
import { useConformingCandidates } from "@/outputs/render/hooks/useConformingCandidates.ts";
import { useDataGraphObjects } from "@/outputs/render/hooks/useDataGraphObjects.tsx";
import { useOptionLookups } from "@/outputs/render/hooks/useOptionLookups.tsx";
import type { CreateInPlaceChoice } from "@/outputs/render/hooks/useCreateInPlace.ts";
import type { SearchResult } from "@/outputs/render/hooks/query.ts";
import type { SubmitResult } from "@/environment.ts";
import type { FilterShape } from "@/facets/filterShape.ts";
import { instancesMatchingFilterShape } from "@/facets/facetQueries.ts";
import { valueFacetShape } from "@/facets/valueFacetShape.ts";
import { shaclInstancesOfClass } from "@/resolution/targets.ts";
import type { PropertyUIElement } from "@/structure/PropertyUIElement.ts";
import "./style.css";

type Props = {
  onClose: () => void;
  shape: PropertyUIElement;
  // The st:FacetRole property shapes of this property's values (see facets/valueFacetShape.ts).
  facetProperties: Quad_Subject[];
  // The value the owning widget holds now, still offered, unlike the property's other values.
  term: Term;
  onSelect: (result: SearchResult) => void;
  // The owning AutoCompleteEditor's own "Create new…" rows (see useCreateInPlace), appended after
  // the results the same way its inline dropdown does - the draft's Modal itself stays owned by
  // the widget, opening on top of this one.
  createChoices: CreateInPlaceChoice[];
};

const NO_INSTANCES: NamedNode[] = [];

// The results here aren't driven by a combobox input, so each option is its own tab stop and
// activates with Enter/Space like a button.
function activateOnKey(event: KeyboardEvent, activate: () => void) {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    activate();
  }
}

/**
 * The modal AutoCompleteEditor's search icon opens instead of its own inline typeahead when
 * Environment.enableFacetSearchForAutocomplete is on and a shape of the property's values has
 * st:FacetRole properties - a nested ShaclRenderer in facet mode (mode: "facet") on just those
 * (see valueFacetShape), so the user can narrow the candidates down through facets instead of only
 * a free-text search.
 *
 * Facet mode never renders a results list of its own (see FacetModeWrapper's own doc comment - it
 * only ever hands the generated filter shape to onSubmit), so this supplies one: every onSubmit
 * fire runs facets/facetQueries.ts's instancesMatchingFilterShape - the filter shape compiled to
 * the same SPARQL a facet's own live counts use - over the candidates, to turn "the
 * constraints the user set" back into "which candidates still qualify." Edit mode's autocomplete
 * picks from the local dataGraph, so this always queries that.
 */
export default function FacetSearchModal({
  onClose,
  shape,
  facetProperties,
  term,
  onSelect,
  createChoices,
}: Props) {
  const outerEnvironment = useEnvironment();
  const { activeInterfaceLanguage } = useInterfaceLanguage();
  const { activeLanguage: activeContentLanguage } = useContentLanguage();
  const fieldLabel = shape.label([activeInterfaceLanguage]);
  const [filterShape, setFilterShape] = useState<FilterShape>();

  const shClasses = useMemo(() => shape.get(sh("class")), [shape]);
  const facetShape = useMemo(() => {
    const { shapesGraph, nodeShape } = valueFacetShape(
      facetProperties,
      shClasses,
      shape.shapesGraph,
    );
    return { shapesGraph, nodeShapes: [nodeShape] };
  }, [facetProperties, shClasses, shape]);

  // Every existing sh:class instance this property could point at, without the values it holds
  // elsewhere - mirrors InstancesSelectEditor's own equivalent "subjects" computation. Here rather
  // than in the owning widget, so a form with a picker per row only checks them once one is open.
  const existingObjects = useDataGraphObjects(shape);
  const instances = useMemo(() => {
    const byIri = new Map<string, NamedNode>();
    for (const shClass of shClasses) {
      for (const instance of shaclInstancesOfClass(shClass, shape.dataGraph, shape.shapesGraph)) {
        if (instance.termType === "NamedNode") byIri.set(instance.value, instance);
      }
    }
    for (const { value } of existingObjects) if (value !== term.value) byIri.delete(value);
    return [...byIri.values()];
  }, [shClasses, shape, existingObjects, term]);
  // Narrowed to the ones that also satisfy this property's sh:node (etc.), undefined until checked.
  const conformingInstances = useConformingCandidates(shape, instances);
  const candidateInstances = conformingInstances ?? NO_INSTANCES;

  // Until the user has set a filter, every candidate matches. Once one is set, the previous
  // result stays shown while the next query runs.
  const [filteredInstances, setFilteredInstances] = useState<NamedNode[]>();
  const matchingInstances = (filterShape && filteredInstances) || candidateInstances;
  useEffect(() => {
    if (!filterShape) return;
    let cancelled = false;
    instancesMatchingFilterShape(filterShape, candidateInstances, {
      source: { kind: "local", store: shape.dataGraph },
      shapesGraph: shape.shapesGraph,
    }).then((matching) => {
      if (!cancelled) setFilteredInstances(matching as NamedNode[]);
    });
    return () => {
      cancelled = true;
    };
  }, [filterShape, candidateInstances, shape.dataGraph, shape.shapesGraph]);

  const lookups = useOptionLookups(shape, matchingInstances);
  const lookupByIri = useMemo(
    () => new Map(lookups.map((result) => [result.iri.value, result])),
    [lookups],
  );

  return (
    <Modal
      open
      className="st-autocomplete__facet-search-modal"
      onClose={onClose}
      title={
        <Localized id="autocomplete-facet-search-title" vars={{ label: fieldLabel }}>
          {`Select a value for ${fieldLabel}`}
        </Localized>
      }
      size="large"
    >
      <div className="st-autocomplete__facet-search">
        <div className="st-autocomplete__facet-search-controls">
          {/* interfaceLanguage/contentLanguage only ever seed this nested renderer's own
              language state at mount (EnvironmentContextProvider/InterfaceLanguageProvider/
              ContentLanguageProvider all freeze their initial props), so a `key` on the active
              outer values forces a remount to pick up a later outer language switch. */}
          <ShaclRenderer
            key={`${activeInterfaceLanguage}::${activeContentLanguage}`}
            mode="facet"
            shapesGraph={facetShape.shapesGraph}
            dataGraph={shape.dataGraph}
            nodeShapes={facetShape.nodeShapes}
            // Both graphs are the form's own, which already hold what it imports.
            enableOwlImports={false}
            widgets={shape.widgetRegistry}
            interfaceLanguage={activeInterfaceLanguage}
            interfaceLocales={outerEnvironment.interfaceLocales}
            contentLanguage={activeContentLanguage}
            contentLanguages={outerEnvironment.contentLanguages}
            corsProxyUrl={outerEnvironment.corsProxyUrl}
            enableFacetTypeUnion={outerEnvironment.enableFacetTypeUnion}
            enableFacetOptionCounts={outerEnvironment.enableFacetOptionCounts}
            enableFacetSingleOptionHiding={outerEnvironment.enableFacetSingleOptionHiding}
            enableFacetTextSearchMerging={outerEnvironment.enableFacetTextSearchMerging}
            facetChangeMode={outerEnvironment.facetChangeMode}
            onSubmit={(result: SubmitResult) => {
              const rootNode = result.dataGraph.getQuads(null, rdf("type"), sh("NodeShape"))[0]
                ?.subject as NamedNode | undefined;
              if (rootNode) setFilterShape({ store: result.dataGraph, rootNode });
            }}
          />
        </div>
        {/* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- custom-styled ARIA listbox; a native <select> can't render rich options */}
        <div className="st-autocomplete__facet-search-results" role="listbox">
          {conformingInstances === undefined ? (
            <div className="st-autocomplete__empty st-combo-empty">
              <Loading />
            </div>
          ) : matchingInstances.length === 0 ? (
            <div className="st-autocomplete__empty st-combo-empty">
              <Localized id="autocomplete-no-results">No results found</Localized>
            </div>
          ) : (
            matchingInstances.map((iri) => {
              const result = lookupByIri.get(iri.value) ?? { iri };
              return (
                <div
                  key={iri.value}
                  // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- native <option> only works inside <select>
                  role="option"
                  aria-selected={false}
                  tabIndex={0}
                  className="st-autocomplete__result"
                  onClick={() => onSelect(result)}
                  onKeyDown={(event) => activateOnKey(event, () => onSelect(result))}
                >
                  <Teaser
                    term={result.iri}
                    label={result.label}
                    classifications={result.classifications}
                    depiction={result.depiction}
                    icon={result.icon}
                    description={result.description}
                  />
                </div>
              );
            })
          )}
          {createChoices.map((choice) => (
            <div
              key={`create-${choice.key}`}
              // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- native <option> only works inside <select>
              role="option"
              aria-selected={false}
              tabIndex={0}
              className="st-autocomplete__result st-autocomplete__result--create"
              onClick={choice.start}
              onKeyDown={(event) => activateOnKey(event, choice.start)}
            >
              <CreateOptionLabel label={choice.label} />
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}
