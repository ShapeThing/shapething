// Load-bearing order: render.tsx must be the first module this entry evaluates. The source has an
// import cycle (preprocess/resolveRdfSources.ts -> ... -> the render tree -> preprocess/index.ts ->
// resolveRdfSources.ts), and preprocess/index.ts reads resolveRdfSources at module-evaluation time
// (its defaultPreprocessors array). Entering the cycle through resolveRdfSources.ts first - as
// importing it at the top here used to - evaluates preprocess/index.ts before resolveRdfSources is
// initialized, and the built dist throws "Cannot access 'resolveRdfSources' before
// initialization" on import. Entering through render.tsx evaluates resolveRdfSources.ts fully first.
export { default as ShaclRenderer, type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { dereferenceUrl, resolveRdfSource } from "@/preprocess/resolveRdfSources.ts";
export {
  type FocusNodeAndNodeShapePair,
  type FocusNodeAndNodeShapeResolutionOptions,
  resolveFocusNodeAndNodeShapePairs,
} from "@/resolution/focusNodeAndNodeShapeResolution.ts";
// groupLabel is spec'd for sh:PropertyGroup nodes, but its lookup (rdfs:label, then sh:name,
// best-matching language, no data-graph/local-name fallback of its own) makes no PropertyGroup-
// specific assumption - it's the one label-resolution export usable on a bare term with no
// enclosing PropertyUIElement (unlike propertyLabel/valueNodeLabel/ontologyLabel, which all
// require one for graph/language context), so it doubles as a plain "this term's own shape-graph
// label" lookup for a caller with just a term + a store. Paired with localName for the final
// fallback groupLabel deliberately omits.
export { groupLabel } from "@/resolution/label.ts";
export { localName } from "@/helpers/localName.ts";
// The same label + language resolution (shui:labelPreference, shui:languagePreference, 8.1/8.2)
// for a bare term and store, no PropertyUIElement needed - for tools that list a shapes graph's
// contents, e.g. the manager. termLabel picks the right one for the term; bestByLanguage +
// configuredLanguages pick among any other literals (e.g. sh:message) the same way. focusNodeLabel
// is for a resource of the data: by the shui:LabelRole of the node shapes it is given.
export {
  focusNodeLabel,
  graphTermLabel,
  nodeShapeLabel,
  propertyShapeLabel,
  termLabel,
} from "@/resolution/label.ts";
export { configuredLanguages } from "@/resolution/language.ts";
export { bestByLanguage } from "@/helpers/bestByLanguage.ts";
// The content languages a store's literals use, and their names - for an embedder's own content
// language picker (see enableContentLanguageSwitcher).
export { usedLanguages } from "@/preprocess/languages.ts";
export { languageLabels } from "@/helpers/languageLabels.ts";
export { localNameLabel } from "@/helpers/localNameLabel.ts";

export { dereferenceUrl, resolveRdfSource };

// Building blocks for tools around the renderer (see "Building on the renderer" in the README).
export { select, type QueryRow } from "@/helpers/queryEngine.ts";
export { prefixedIri } from "@/helpers/prefixedIri.ts";
export { owl, rdf, rdfs, sh, shui, xsd } from "@/helpers/namespaces.ts";
// Common vocabularies by their usual alias, for naming IRIs a document declares no prefix for.
export { prefixes as wellKnownPrefixes } from "@/helpers/namespaces.ts";
// The renderer's tooltip, for tools around it to look the same.
export { default as Tooltip } from "@/outputs/render/components/Tooltip/index.tsx";
// How the renderer's modals leave, for a host's own dialogs to do it the same way: around one that is only
// rendered while it is open (and which registers itself with usePresentDialog), and to close one.
export {
  default as ModalPresence,
  usePresentDialog,
} from "@/outputs/render/components/Modal/ModalPresence.tsx";
export { closeDialog, isLeaving } from "@/outputs/render/components/Modal/closeDialog.ts";
// The renderer's shui:ClassificationRole chips, one or all of a value's, for a host that shows the same chips in its own
// trees (the Manager's hierarchy) - so they look and read identically to a page's.
export {
  default as ClassificationChip,
  ClassificationChips,
  type Classification,
} from "@/outputs/render/components/ClassificationChip/index.tsx";
// The same "leave these classifications out" rule every value display applies (see
// Environment.hiddenClassifications), for a tool that draws its own chips.
export { visibleClassifications } from "@/outputs/render/components/ClassificationChip/visibleClassifications.ts";
// The stable gradient a classification chip is tinted by, for a tool that draws its own chips.
export { stringToGradient } from "@/helpers/stringToGradient.ts";
// Which property shapes the renderer combines into one property: every property shape reachable
// from the applicable shapes (through sh:node and sh:and), grouped by canonical path.
export { groupShapesByPath, walkShapeComposition } from "@/structure/shapeComposition.ts";
// What facet mode's filter shape (its onSubmit dataGraph) lets through, as a SPARQL pattern over
// ?this: the same one the facets' own counts run, for a tool to filter its own queries by.
export { compileFilter, type CompileOptions } from "@/facets/compileFilter.ts";
export type { FilterShape } from "@/facets/filterShape.ts";

// A live store: passed as dataGraph (or shapesGraph) the renderer uses it in place and follows
// every write to it, instead of copying it - see RawEnvironment.dataGraph.
export { makeReactive, transact, untracked } from "@/helpers/reactiveRdfStore.ts";

// Public types/values an embedder needs to configure ShaclRenderer, type an onSubmit handler, or
// write their own preprocessor / custom widget.
export {
  type Environment,
  type RawEnvironment,
  type SubmitResult,
  defaultEnvironment,
  minimalEnvironment,
} from "@/environment.ts";
export { type Preprocessor, defaultPreprocessors } from "@/preprocess/index.ts";
export type { RdfSource, SparqlEndpointUrl } from "@/types/RdfSource.ts";
export { sparqlEndpoint } from "@/types/RdfSource.ts";
export type { BCP47, LanguageRange } from "@/types/BCP47.ts";
export type { Severity } from "@/types/severity.ts";
export { DEFAULT_LOCALE, type LocaleLoader, type LocaleLoaderOverrides } from "@/l10n/locales.ts";
// The widget SDK: widget contract types, the bundled registry, structure elements and the hooks
// bundled widgets are built on - see widgetSdk.ts.
export * from "@/widgetSdk.ts";
// A value export here (widgetSdk.ts only re-exports its type) - group widgets receive one.
export { GroupUIElement } from "@/structure/GroupUIElement.ts";
