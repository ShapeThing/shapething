import type { BlankNode, NamedNode, Quad, Quad_Subject, Term } from "@rdfjs/types";
import { RdfStore } from "rdf-stores";
import type { CalendarOptions } from "@fullcalendar/react";
import { ex } from "@/helpers/namespaces.ts";
import type { BCP47 } from "@/types/BCP47.ts";
import type { RdfSource } from "@/types/RdfSource.ts";
import type { DataEndpoint } from "@/helpers/queryEngine.ts";
import type { LocaleLoaderOverrides } from "@/l10n/locales.ts";
import type { Widgets } from "@/widgets/types.ts";
import type { ResolvedReport } from "@/validation/report.ts";
import type { ScoringGraphs } from "@/scoring/split.ts";
import type { WidgetReporter } from "@/scoring/report.ts";

// What the edit mode form hands back on submit: a fresh RdfStore containing a copy of every quad
// currently in dataGraph (not the live, reactive dataGraph itself), plus the quads added/removed
// since the form was first shown - the diff between dataGraph's quads at mount and at submit time.
export type SubmitResult = {
  dataGraph: RdfStore;
  additions: Quad[];
  deletions: Quad[];
  // Edit mode only: the focus node as submitted - Environment.focusNode, unless it was renamed
  // through Environment.enableFocusNodeEditor, in which case every quad above already uses this.
  focusNode?: NamedNode | BlankNode;
  // Edit mode only: whether the submitted data conforms to the shapes (no sh:Violation; warnings
  // and infos don't count). Only ever false through Environment.enableSaveWithViolations.
  conforms?: boolean;
};

export type Environment = {
  shapesGraph: RdfStore;
  dataGraph: RdfStore;
  // The widget matchers (shui:WidgetScore, shui:WidgetAcceptMatcher, SHACL UI 4) and the shapes
  // they reference, for every mode at once. Leave empty for the widget set's own score.ttl files.
  scoresGraph: RdfStore;
  // Filled in by preprocessing (preprocess/scoresGraph.ts), not by callers: scoresGraph split into
  // one scoring graph per mode - see scoring/split.ts.
  scoresGraphs?: ScoringGraphs;
  // Receives what widget selection reports (SHACL UI 4.1 and 5): a matching widget this renderer
  // doesn't implement, no widget at all, a pinned widget that can't be used - see
  // scoring/report.ts. Defaults to logging each distinct report once on the console.
  onWidgetReport?: WidgetReporter;
  // Existing triples also present here render read-only in edit mode - their shui:viewer widget
  // instead of their shui:editor, with no remove control - found by walking a property's own path
  // through this graph the same way getObjects() walks dataGraph (see
  // PropertyUIElement.isReadOnly()). Driven purely by graph membership, nothing else - the
  // motivating case is an embedder materializing inferred/derived triples into dataGraph alongside
  // the user's own asserted ones, which shouldn't be directly editable. The shapes graph's
  // shui:readOnlyGraph (3.4) adds dataGraph's triples in the named graphs it lists to this (see
  // preprocess/readOnlyGraphs.ts). Unset (the default) means nothing is read-only, same as before
  // this field existed. Triples mode does the same for each triple. Ignored in every other mode.
  readOnlyGraph?: RdfStore;
  // View mode only: what changed in dataGraph, rendered as a diff. dataGraph is the data as it is
  // *now*; additionsGraph holds the triples that were added to get there, deletionsGraph the ones
  // that were removed (and so are no longer in dataGraph) - exactly SubmitResult's additions and
  // deletions, so an edit's result can be shown back as-is. Removed values are rendered (struck
  // through) alongside the current ones, added values are highlighted, and a property where one
  // xsd:string/rdf:langString value was swapped for another shows a single value with the change
  // marked inside its text. Values are matched by term equality, so blank nodes only line up when
  // the graphs share the same blank node terms (as SubmitResult's do). Ignored in other modes.
  additionsGraph?: RdfStore;
  deletionsGraph?: RdfStore;
  // View mode only: triples to point out, e.g. the one a link elsewhere is about. Every value a
  // property's path reaches in this graph is marked - by graph membership alone, as with
  // readOnlyGraph - the collapsed group or the tab it is in opens, and the first one scrolls into
  // view: when the form first shows, and again for each new graph. Matched by term equality, so for
  // blank nodes see additionsGraph above. It changes nothing in what is rendered, so triples that
  // aren't in dataGraph do nothing. Live: a new graph keeps the form. Ignored in other modes.
  highlightGraph?: RdfStore;
  // Report mode only, and required there: a SHACL validation report (an sh:ValidationReport and
  // its sh:result values, SHACL 1.2 Core 3.6) to render. shapesGraph and dataGraph are both
  // optional alongside it - without shapes, each result renders under a property generated from
  // its own sh:resultPath; without data, the values the report itself mentions are shown (see
  // preprocess/validationReport.ts). Ignored in other modes.
  validationReport?: RdfStore;
  // Filled in by preprocessing (preprocess/validationReport.ts), not by callers, in report mode:
  // validationReport's results matched onto shapesGraph - see validation/report.ts.
  report?: ResolvedReport;
  // Filled in by preprocessing (preprocess/diff.ts), not by callers, when additionsGraph or
  // deletionsGraph is given in view mode: the data as it is now and as it was before the change.
  // dataGraph itself then holds both (now plus the deletions), so removed values still render.
  diffGraphs?: { current: RdfStore; previous: RdfStore };
  // Filled in by preprocessing, not by callers: the triples dataGraph gained from its owl:imports
  // (and not asserted by the data itself). They stay in dataGraph so labels/class hierarchies from
  // imported vocabulary still resolve, but this separate record lets SubmitResult.dataGraph leave
  // them out - an embedder gets back only its own data, not the vocabulary it pulled in.
  importedDataGraph?: RdfStore;
  // The pluggable widget set to resolve editors/viewers/groups from (see widgets/types.ts's
  // Widgets, widgets/registry.ts's defaultWidgets). Left unset here - same convention as
  // scoresGraph starting empty - and filled in by preprocess/widgets.ts's resolveWidgets, which
  // defaults to defaultWidgets only when the caller supplies nothing at all: any value given here,
  // even a partial replacement built by spreading defaultWidgets, means the bundled widgets never
  // load.
  widgets?: Widgets;
  // A CORS proxy URL prefix, used as a fallback whenever a network fetch this package makes fails
  // directly - a shapesGraph/dataGraph/scoresGraph/readOnlyGraph URL, an owl:imports target, or a
  // federated shui:searchQuery/sh:select SERVICE endpoint - typically because the remote server
  // doesn't send permissive CORS headers. The direct URL is always tried first (with its own
  // existing retries, where those already exist); only once that's exhausted is the request retried
  // once more through `${corsProxyUrl}${encodeURIComponent(url)}` (e.g. "https://corsproxy.io/?url="
  // or a self-hosted equivalent). Unset (the default) means no fallback - a direct-fetch failure is
  // thrown/rejected the same as before this field existed.
  corsProxyUrl?: string;
  // Ignored in facet mode except for one thing: modes/facet/index.tsx reuses it (when set to
  // anything other than the default placeholder) as the IRI of the generated filter shape itself
  // - see structure/filterShape.ts's createFilterShape. Facet mode has no single focus node to
  // render, so there's nothing else this field could otherwise mean there.
  // A blank node works too (e.g. a SHACL property shape declared inline as `sh:property [ ... ]`),
  // with one difference: it has no identifier to edit, so the focus node editor is never offered.
  focusNode: NamedNode | BlankNode;
  nodeShapes: Quad_Subject[];
  // Every `@prefix alias: <base>` (or `PREFIX`/JSON-LD `@context` equivalent) declaration actually
  // found while parsing shapesGraph's and dataGraph's own RDF source text/URLs (see
  // preprocess/resolveRdfSources.ts) - keyed by alias, most-recently-parsed source wins on a
  // clashing alias. This is the one thing resolveRdfSources must capture *during* parsing rather
  // than derive afterwards the way contentLanguages/interfaceLanguages do: a parsed RdfStore holds
  // only quads, not the prefix declarations that produced them. helpers/prefixedIri.ts merges this
  // in over its own hardcoded vocabulary list (preferring a document's own alias for a namespace it
  // already knows) so IRIEditor and friends echo back the same prefix the source document itself
  // used, not an unrelated guess. Empty when every source was an already-materialized RdfStore/Quad
  // array (e.g. an embedder passing in pre-parsed data) - there's no source text left to read a
  // prefix declaration from in that case.
  sourcePrefixes: Record<string, string>;
  mode: "edit" | "view" | "facet" | "report" | "table" | "triples" | "calendar" | "list";
  interfaceLanguage: BCP47;
  // Interface locales (Fluent .ftl loaders), keyed by BCP47 tag, layered over the ones the
  // library ships out of the box. A tag already shipped built-in can be given here too, either to
  // override it with the caller's own translation, or to remove it entirely by giving `null` -
  // e.g. to ship with just a single interface language and no InterfaceLanguageSwitcher at all.
  // See l10n/locales.ts for the built-in set.
  interfaceLocales: LocaleLoaderOverrides;
  // Every language available to switch the interface (chrome) to: the shipped/overridden .ftl
  // locales unioned with every language tag found on sh:name/sh:description in shapesGraph (see
  // preprocess/languages.ts) - so a shape authored with labels in a language the library has no
  // .ftl translation for can still be selected, even though chrome text itself then falls back.
  interfaceLanguages: BCP47[];
  contentLanguage: BCP47;
  // Every language available to switch content to: whatever the caller specified, unioned with
  // every language tag actually found in dataGraph (see preprocess/languages.ts). shapesGraph is
  // deliberately excluded - its language tags (sh:name/sh:description chrome labels, etc.) feed
  // interfaceLanguages instead, not this.
  contentLanguages: BCP47[];
  // How a multi-lingual property's translations are presented: "switcher" shows one language at
  // a time, controlled by a single global content language switcher (ContentLanguageSwitcher) -
  // every *WithLangEditor widget's own per-value language <select> stays hidden, since there's
  // nothing to pick per value when only one language is ever shown at once. "individual" is the
  // opposite: every existing translation renders side by side, each with its own per-value
  // language <select> to pick/change its language, and there is no global switcher at all.
  languageMode: "switcher" | "individual";
  // How a property's label is positioned relative to its value in VIEW MODE ONLY (edit mode
  // always stacks the label above the value, unaffected by this): "block" (the default) stacks
  // the label above the value, same as edit mode; "inline" places it beside the value on the same
  // line instead; "columns" lays every property out as a row of two columns - the label in a
  // column of a fixed width (--st-label-column-width, a long label wraps inside it), the value(s)
  // in the column beside it, so the values of all properties line up. "columns" is opt-in: it
  // suits a short label beside short values, and a wide widget (a table) or a very long label
  // can read worse in it. A single global setting for now - not read from shapes - though a
  // preprocessor could later derive it per-property/per-shape and fold it in here before render,
  // the same way scoresGraph etc. get resolved. See FormElement's own labelLayout prop, applied in
  // view mode's PropertyUIComponent.
  viewModeLabelLayout: "block" | "inline" | "columns";
  // When multiple widgets are available for a property, allow switching between them. If false, the first widget will be used and no switching will be possible.
  enableWidgetSwitching?: boolean;
  // When a property has sh:or/sh:xone branches, allow switching between them. If false, the first matching branch will be used and no switching will be possible.
  enableLogicalBranchSwitching?: boolean;
  // When a property's sh:path is a top-level sh:alternativePath whose every branch is a plain
  // predicate (e.g. `sh:alternativePath (dc:title rdfs:label)`), allow switching which branch
  // predicate an existing value is stored under (see PropertyUIElement.setAlternativePathBranch). A
  // "complex" alternative (any branch that's itself a sequence/inverse/nested alternative) has no
  // single, unambiguous place to move a value to or from and is unaffected by this flag - it always
  // stays read-only for writes, the same as before this flag existed. If false, the first branch
  // already holding a value (or the first declared branch, if none do) is used for every write and
  // no switching is possible.
  enableAlternativePathSwitching?: boolean;
  // When true, ContentLanguageSwitcher (languageMode "switcher") and each value's own
  // ValueLanguageSelect (languageMode "individual") offer an option to create a brand new BCP47
  // language at runtime, in addition to the ones supplied via `languages`/found in the graphs/
  // declared via sh:languageIn.
  enableContentLanguageCreation?: boolean;
  // When true, the predicate of a property will be included in the label's title attribute. This is useful for debugging and for users who want to see the underlying data model.
  enableShPathInLabelTitle?: boolean;
  // When true, every property renders a collapsible debug block listing the property shapes that were
  // merged into it (all sharing its sh:path), the node shape(s) declaring each, and each one's own
  // triples - for tracing a merged constraint back to where it was declared.
  enablePropertyShapeSources?: boolean;
  // When false, the renderer never shows its own interface language switcher - for an embedder
  // that controls the interface language itself (an app-wide switcher passing `interfaceLanguage`
  // in) while still keeping several interface locales available. When true (the default), the
  // switcher shows whenever there is more than one interface language to pick from.
  enableInterfaceLanguageSwitcher?: boolean;
  // When false, the renderer never shows its own content language switcher (languageMode
  // "switcher") - for an embedder that picks the content language itself (an app-wide picker
  // passing `contentLanguage` in). Values are still narrowed to that language. When true (the
  // default), the switcher shows whenever there is a language to switch to.
  enableContentLanguageSwitcher?: boolean;
  // When true, shows a trash icon inside the content language switcher.
  enableFullLanguageRemoval?: boolean;
  // When true, renders a heading above the form: "Edit {resource label}" / "Create {shape label}"
  // in edit mode (depending on whether the focus node had any triples at mount), the resource's
  // label in view mode, and "Search {shape label}" in facet mode (see components/Title).
  enableTitle?: boolean;
  // When true, languages detected on sh:name/sh:description in the shapes graph but not covered
  // by an interface locale are also offered in the interface language switcher - useful when the
  // shapes graph contains labels in a language the library doesn't ship a translation for. When
  // false, interfaceLanguages is exactly the .ftl locale set, so removing a built-in locale via
  // `interfaceLocales` (e.g. `{ "nl-NL": null }`) actually removes it rather than having it
  // reappear because some shape happens to carry a label in that language. true in
  // defaultEnvironment, false in minimalEnvironment.
  enableInterfaceLanguageWithShapesLabelsOnly?: boolean;
  // Enables the "Edit in place" button on shui:EnumSelectEditor when the selected value is a sh:node. When false, the button will not be shown and the user will have to navigate to the linked resource to edit it.
  enableEditInPlace?: boolean;
  // Enables shui:LabelViewer opening an IRI value read-only in a modal (via resolution/targets.ts's
  // shapesTargetingNode) when that value both already exists in dataGraph and is targeted by a
  // shape in shapesGraph, instead of only ever linking out to it. When false (or when the value
  // has no shape to render), the link behaves as a plain external link.
  enableViewInPlace?: boolean;
  // Enables a "Create new" option on reference-picking widgets (shui:InstancesSelectEditor,
  // shui:AutoCompleteEditor) for properties whose value is a resource (sh:class), in addition to
  // picking one of the resources already in dataGraph. Mints a fresh instance and opens it for
  // editing right away (see valueNodeShapes) - the sibling feature to enableEditInPlace, for
  // creating rather than editing a referenced resource. When false, only existing instances can be
  // picked, same as before this option existed.
  enableCreateInPlace?: boolean;
  // Edit mode only. Shows an "Identifier" field above the form for the IRI of the resource being
  // edited - and, with enableCreateInPlace, of a resource created in place, instead of keeping its
  // minted urn:uuid. The rename is applied when the form is submitted (every quad using the old IRI,
  // as subject or object, then uses the new one - see SubmitResult.focusNode), not while editing,
  // so the rest of the form keeps working against the focus node it was opened for. Off by default:
  // most embedders mint identifiers themselves rather than letting users pick them.
  enableFocusNodeEditor?: boolean;
  // Shows a link icon next to a NamedNode value in AutoCompleteOption (used by
  // shui:AutoCompleteEditor/InstancesSelectEditor's dropdown and selected-value display), linking
  // out to the term's own IRI in a new tab. When false, the icon is omitted and the value is
  // otherwise not directly navigable to from there.
  enableLinksToResources?: boolean;
  // Classification chips to leave out wherever a value display shows them (shui:LabelViewer, the
  // Teaser, shui:AutoCompleteEditor's selected values, the calendar's events), by the
  // classification value's own term. The motivating case: an embedder whose whole context is one
  // concept scheme passes that scheme here, so the skos:inScheme chip that would otherwise repeat
  // on every concept's value is not shown, while a value's membership of another (external) scheme
  // still is. Unset (the default) shows every classification. A live prop: changing it re-renders
  // chips without rebuilding the form.
  hiddenClassifications?: readonly Term[];
  // Edit mode only. Enables Ctrl+Z/Ctrl+Y (and Ctrl+Shift+Z as a redo alias) to undo/redo edits to
  // dataGraph for the current session (see helpers/reactiveRdfStore.ts's History, and
  // EditModeWrapper). Ignored while focus is inside a text input/textarea/contentEditable element,
  // so the browser's own native text-undo still works for an in-progress, not-yet-committed edit.
  // Set to false when an embedder's host page already binds these keys to something else.
  enableUndoRedo?: boolean;
  // Edit mode only. Normally an sh:Violation blocks submitting the form. With this on, a
  // "Save with validation failures" button takes the submit button's place while the form shows a
  // violation, and submits it anyway - onSubmit then receives data that doesn't conform to the
  // shapes, with SubmitResult.conforms false. Off by default.
  enableSaveWithViolations?: boolean;
  // Called when the edit mode form is submitted - or, in facet mode, with the generated filter
  // shape (see structure/filterShape.ts and facetChangeMode below). Both hand back the same
  // SubmitResult shape (a fresh, non-reactive RdfStore plus its additions/deletions since the
  // session started empty), so a caller doesn't need mode-specific handling to consume either.
  // In triples mode, after every edit, with the additions/deletions since the last call.
  onSubmit?: (result: SubmitResult) => void;
  // Edit mode only. Called with true once the form holds changes that submitting would save, and
  // with false when it no longer does (an undo back to where it started) - e.g. for an embedder
  // that asks before closing a form with unsaved changes. What the form fills in by itself when it
  // opens (a new resource's rdf:type and sh:defaultValues) isn't a change here.
  onDirtyChange?: (dirty: boolean) => void;
  // Facet mode only. "live" (the default) calls onSubmit continuously, debounced, every time
  // interacting with a facet changes the generated filter shape - matching typical faceted-search
  // UX (results update as you refine). "submit" instead withholds every call until an explicit
  // apply action (facet mode then renders its own <form>/submit button, mirroring edit mode's).
  facetChangeMode?: "live" | "submit";
  // Facet mode only, and only relevant when more than one facetable root shape was discovered
  // (see resolution/targets.ts's facetableRootShapes). When false (the default), NodeUIComponent
  // shows an explicit TypeSelector and renders only the currently-selected type's own properties -
  // switching type prunes constraints that belonged only to the previous one.
  //
  // When true, TypeSelector is dropped entirely and every discovered root shape's properties
  // render together instead, deduplicated by canonical path the same way a single shape's own
  // co-path property shapes already are (see structure/childrenForShape.ts, which already accepts
  // an array of shapes for exactly this). There is no synthetic rdf:type facet in this mode - each
  // ordinary facet becomes an *implicit* type selector on its own: setting a constraint on a
  // property only one type actually has can only ever match instances of that type, without ever
  // needing to say so explicitly. Facets belonging to different types can be set at the same time,
  // which naturally narrows results to their intersection - instances satisfying every constraint
  // given, however many types those constraints happen to be drawn from - rather than forcing a
  // choice of exactly one type up front.
  enableFacetTypeUnion?: boolean;
  // Facet mode only. When true, an ordinary facet (CategoryFacet's options, a range facet's
  // min/max once at least one bound is filled in, or TextSearchFacet once something is typed)
  // shows a count - how many target instances currently qualify, each a COUNT(DISTINCT) query
  // against the facet source (see facets/facetQueries.ts). This is a *live, re-narrowing* count:
  // it excludes instances that fail any *other* currently-active facet constraint (see
  // facets/compileFilter.ts), so selecting a value in one facet updates the counts shown
  // on every other facet - typical faceted-search behavior. A facet's own constraint is excluded
  // from narrowing its own counts, so multi-selecting within the same sh:in (an OR) doesn't shrink
  // its sibling options' counts against each other. The option list itself (which values/range
  // exist at all) is unaffected - only the count next to them narrows, so a currently-zero option
  // stays visible rather than disappearing. TypeSelector's own root-shape counts ("Product (n)")
  // are the one exception: they stay a static per-type instance count, not narrowed by other active
  // facets. When false (the default), no count is shown at all, same as before this option existed.
  enableFacetOptionCounts?: boolean;
  // When true, preprocess/shapes.ts's addMissingShapes scans dataGraph for classes (rdf:type
  // values) that no shape in shapesGraph already targets, and mints a synthetic sh:NodeShape -
  // sh:targetClass - with a bare sh:property/sh:path for each predicate actually used by that
  // class's instances, so otherwise-unshaped data still renders as something editable. A class
  // already covered by some shape is left untouched, even if that shape is missing some properties
  // its instances carry. A root shape (nodeShapes) that declares no target of its own - a generic
  // shape - is topped up from the focus node's own predicates instead, as no class leads to it.
  // Off by default: a shapesGraph is normally authored deliberately, and this
  // is meant as a fallback for exploring/rendering data that has none, not a silent, ongoing
  // overlay on top of an intentionally scoped shape.
  enableMissingShapesGeneration?: boolean;
  // When true, preprocess/ontologyLabels.ts's dereferenceMissingPropertyNames scans shapesGraph for
  // property shapes (sh:path) whose path is a plain predicate IRI and that have no sh:name (or
  // whatever shui:labelPreference configures instead) in any language, dereferences that predicate's
  // own IRI over HTTP, and merges whichever rdfs:label triples it finds there (describing the
  // predicate itself) into shapesGraph - so propertyLabel() (resolution/label.ts) still has
  // something better than the raw local name to fall back to. A predicate that fails to dereference
  // is skipped, not thrown. Off by default: this fires one HTTP request per otherwise-unnamed
  // property, which isn't free and depends on the ontology's own IRI actually being dereferenceable.
  enableMissingPropertyNameDereferencing?: boolean;
  // When false, owl:imports in the sources are left as they are instead of being dereferenced and
  // merged in. For an embedder that has already loaded the imports into the stores it passes.
  // "shapesGraph" follows them in the shapes graph only: for an embedder whose data already holds
  // its imports, while its shapes import what they need themselves (a vocabulary's terms for a
  // dropdown, say).
  enableOwlImports?: boolean | "shapesGraph";
  // Facet mode only. When true, preprocess/shapes.ts's mergeFacetTextSearchProperties folds every
  // sh:property of a facetable root shape (resolution/targets.ts's facetableRootShapes) that
  // declares sh:datatype xsd:string/rdf:langString and has no st:facet of its own into one combined
  // property instead - sh:path an sh:alternativePath across all of their predicates, explicitly
  // tagged st:facet st:TextSearchFacet - so there is one free-text search box covering every such
  // field at once, rather than a separate search box per plain text property. Facet widgets are
  // otherwise entirely hardcoded via st:facet, so a property already given one (any widget,
  // including TextSearchFacet itself) is left exactly as it was, never folded in. Off by default: a
  // shapesGraph that deliberately gives each string property its own st:facet should stay that way
  // unless this merge is opted into.
  enableFacetTextSearchMerging?: boolean;
  // Enables an alternate search flow on shui:AutoCompleteEditor: clicking its search icon opens a
  // modal containing a nested ShaclRenderer in facet mode (mode: "facet", see modes/facet/), so the
  // user can narrow candidates down through facets instead of only free-text search - handy once a
  // class has enough properties that typing a label isn't the fastest way to find one. Facet mode
  // has no results list of its own (see FacetModeWrapper's doc comment - it only ever hands the
  // generated filter shape to onSubmit); AutoCompleteEditor's own modal supplies one by applying
  // that filter shape to its candidates (facets/facetQueries.ts's instancesMatchingFilterShape).
  // Only takes effect when a shape of the property's values (its sh:node, or one targeting its
  // sh:class) has properties with shui:propertyRole st:FacetRole: those are the facets, each with
  // its own st:facet if it declares one. When false (the default) or without such a property, the
  // search icon opens the ordinary inline typeahead.
  enableFacetSearchForAutocomplete?: boolean;
  // Facet mode only. When true, a facet that offers only one option (or none at all) is hidden
  // entirely: with nothing to choose between, it can only ever narrow to that one value, so it
  // isn't worth a row. Which facets this touches follows the widgets themselves - only the ones
  // whose options are an actual pick list report how many they have (see FacetWidgetProps'
  // reportOptionCount: CategoryFacet, AutoCompleteFacet, SubClassFacet, ConceptSchemeFacet); a
  // range, text search, count or map facet never reports and is never hidden. Off by default.
  enableFacetSingleOptionHiding?: boolean;
  // Every image the renderer shows (shui:ImageViewer, and the depictions and icons next to labels,
  // in dropdowns, teasers and option tiles) is loaded through https://wsrv.nl, resized to about
  // the size it is shown at, instead of downloading the full original. When the resized image
  // fails, the original is loaded instead (hooks/useResizedImage.ts). Images wsrv.nl can not reach
  // (data and blob URLs, local hosts) and SVGs are always loaded directly - see
  // helpers/resizedImageUrl.ts. On in defaultEnvironment; turn it off to never send image URLs to
  // wsrv.nl.
  enableImageResizing?: boolean;
  // shui:ImageViewer opens the image in a PhotoSwipe lightbox when clicked, instead of following
  // its link to a new tab: zooming from the thumbnail, as a gallery of every image on the screen
  // (inside the open <dialog> when the image is in one). Clicks with a modifier key still follow
  // the link. PhotoSwipe itself is only loaded on the first click. On in defaultEnvironment.
  enableImageLightbox?: boolean;
  // The renderer contacts no other origin than the page's own until the user allows that origin,
  // in a panel it shows above the form (Allow / Block, remembered per origin in localStorage).
  // Data requests (dereferencing, owl:imports, SPARQL endpoints, label lookups, searches) wait for
  // the decision; images, audio, video, Iconify icons and maps are left out until their origin is
  // allowed. With image resizing on, wsrv.nl is asked for first. Page-wide: while one renderer
  // with it is mounted, every renderer on the page is guarded. Requests the embedder's own page
  // makes aren't seen, nor the tiles a map style points to. See helpers/requestGuard.ts. Off by
  // default.
  enableExternalRequestApproval?: boolean;
  // View mode shows a property's sh:defaultValue values when the data states none, instead of
  // leaving the property out. They are only shown, never written to the data graph, and are marked
  // with data-default="true". Not in report mode, where a missing value is what's being reported.
  // Off by default: a default is where a new value starts (see structure/defaultValues.ts), and
  // reading it as a claim about data that doesn't state the property is the embedder's choice.
  enableDefaultValuesInViewMode?: boolean;
  // MapLibre GL style URL used by every map-based st: widget (GeoEditor, MapViewer, MapFacet) -
  // a single shared setting rather than a per-widget one, since they're always meant to look the
  // same within one embedder. Defaults to a public OpenFreeMap style; override to point at a
  // self-hosted or branded style instead.
  mapStyleUrl?: string;
  // The data queried instead of the local dataGraph, so the renderer works over a dataset far too
  // large to load into the browser. Used by facet mode (option values, counts, range bounds and
  // the matching instances, see facets/facetQueries.ts), by the collection outputs (table,
  // calendar and list: which resources, sorted and paged, and the page's own triples, see
  // useCollection.tsx) and for the values of sh:values node expressions that read beyond the
  // loaded resource (see useDerivedValues.ts). Given as an RdfSource: a SPARQL endpoint (a URL
  // whose path ends in /sparql), whose queries are each shipped whole, in one request, so the
  // endpoint does the aggregation - or any other RdfSource (RDF text, a URL to a file, a store),
  // loaded once and queried locally through Comunica. Unset (the default) runs the exact same
  // queries against the local dataGraph. The shapes graph (targets, widgets, class taxonomies) is
  // still read locally. Resolved by preprocessing to the endpoint's URL or the loaded store.
  dataEndpoint?: DataEndpoint;
  // A facet filter shape: what facet mode hands to onSubmit as its SubmitResult.dataGraph, or any
  // RdfSource holding one. In facet mode it is the filter to open on - the generated shape is seeded
  // from it, so a restored filter renders its constraints already applied (see
  // modes/facet/index.tsx). In the collection outputs (table, calendar and list) it narrows the
  // collection - the targets of nodeShapes - to the resources the shape matches. Resolved by
  // EnvironmentContextProvider (it is a live prop). See collection/collectionQuery.ts.
  filterGraph?: RdfStore;
  // The filter shape in filterGraph to use. Unset: its one sh:NodeShape that no other node refers
  // to, as facet mode writes it.
  filterShape?: NamedNode;
  // Table and triples mode only. How many resources, or triples, one page shows; list mode shows
  // every one.
  pageSize?: number;
  // Triples mode only: show the triples of this named graph in dataGraph alone, and what is written
  // in its default graph, where new values go. The rest of dataGraph is still read, e.g. for
  // labels. Unset, every triple the data itself holds shows, not what its owl:imports added.
  namedGraph?: NamedNode;
  // Calendar mode and st:CalendarViewer: the view the calendar opens in - a month grid (the
  // default), a week or a day with times, or an agenda listing the month's events.
  calendarView?: "month" | "week" | "day" | "agenda";
  // Calendar mode and st:CalendarViewer: the views the toolbar switches between, in order -
  // ["month", "week", "agenda"] by default. With one view there is nothing to switch, and the
  // switch is left out. The calendar opens in calendarView, else in the first of these.
  calendarViews?: ("month" | "week" | "day" | "agenda")[];
  // Calendar mode and st:CalendarViewer: the day the calendar opens on, YYYY-MM-DD - today when
  // omitted.
  calendarDate?: string;
  // Calendar mode and st:CalendarViewer: options handed to FullCalendar as they are, over the
  // renderer's own - e.g. { firstDay: 0 } to start the week on Sunday, { slotMinTime: "08:00" } for
  // the week view, or { weekends: false }. The events, the toolbar and how an event shows stay the
  // renderer's: what is in the calendar is up to the shapes. See https://fullcalendar.io/docs.
  calendarOptions?: CalendarOptions;
};

// What flows through the preprocessor chain before it's fully resolved: the graph fields may
// still be an unparsed/undereferenced RdfSource rather than a ready RdfStore. RdfStore is itself
// a valid RdfSource, so a fully-resolved Environment already satisfies this type - preprocessors
// don't need a different type per stage of the chain.
export type RawEnvironment = Omit<
  Environment,
  | "shapesGraph"
  | "dataGraph"
  | "scoresGraph"
  | "readOnlyGraph"
  | "additionsGraph"
  | "deletionsGraph"
  | "highlightGraph"
  | "validationReport"
  | "dataEndpoint"
  | "filterGraph"
> & {
  shapesGraph: RdfSource;
  // Any other source (a store too) is copied: the caller never sees the renderer's edits, and new
  // data means a new source, which rebuilds the form. A store made reactive with makeReactive() is
  // instead used as-is, live: the caller writes to it (e.g. data that arrives later) and the form
  // follows in place - only the properties reading what changed re-render, nothing remounts - and
  // the renderer's own edits land in it. Being the same store, it never rebuilds the form. Wrap
  // writes that set up data rather than edit it in untracked(), or they become undo steps.
  dataGraph: RdfSource;
  scoresGraph: RdfSource;
  readOnlyGraph?: RdfSource;
  additionsGraph?: RdfSource;
  deletionsGraph?: RdfSource;
  // Used as filterGraph is: a store as is, any other source once it is loaded.
  highlightGraph?: RdfSource;
  validationReport?: RdfSource;
  dataEndpoint?: RdfSource;
  // A store is used as is, by identity, so a facet form's live filter narrows at once. Any other
  // source is loaded first, the previous filter staying in place meanwhile.
  filterGraph?: RdfSource;
};

export const defaultEnvironment: Environment = {
  shapesGraph: RdfStore.createDefault(),
  dataGraph: RdfStore.createDefault(),
  scoresGraph: RdfStore.createDefault(),
  focusNode: ex("focusNode"),
  nodeShapes: [],
  sourcePrefixes: {},
  mode: "edit",
  interfaceLanguage: "en-GB",
  interfaceLocales: {},
  interfaceLanguages: [],
  contentLanguage: "en-GB",
  contentLanguages: [],
  languageMode: "switcher",
  viewModeLabelLayout: "block",
  enableWidgetSwitching: true,
  enableLogicalBranchSwitching: true,
  enableAlternativePathSwitching: true,
  enableContentLanguageCreation: true,
  enableShPathInLabelTitle: true,
  enableFullLanguageRemoval: true,
  enableInterfaceLanguageSwitcher: true,
  enableContentLanguageSwitcher: true,
  enableTitle: false,
  enableInterfaceLanguageWithShapesLabelsOnly: true,
  enableEditInPlace: true,
  enableViewInPlace: true,
  enableCreateInPlace: true,
  enableFocusNodeEditor: false,
  enableLinksToResources: true,
  enableUndoRedo: true,
  enableSaveWithViolations: false,
  facetChangeMode: "live",
  enableFacetTypeUnion: false,
  enableFacetOptionCounts: false,
  enableMissingShapesGeneration: false,
  enableMissingPropertyNameDereferencing: false,
  enableOwlImports: true,
  enableFacetTextSearchMerging: false,
  enableFacetSearchForAutocomplete: false,
  enableFacetSingleOptionHiding: false,
  enableImageResizing: true,
  enableImageLightbox: true,
  enableExternalRequestApproval: false,
  enableDefaultValuesInViewMode: false,
  mapStyleUrl: "https://tiles.openfreemap.org/styles/bright",
};

export const minimalEnvironment: Omit<Environment, "scoresGraph" | "shapesGraph" | "dataGraph"> = {
  focusNode: ex("focusNode"),
  nodeShapes: [],
  sourcePrefixes: {},
  mode: "edit",
  interfaceLanguage: "en-GB",
  interfaceLocales: {
    "nl-NL": null, // remove Dutch from the shipped set, so only en-GB is available
  },
  interfaceLanguages: [],
  contentLanguage: "en-GB",
  contentLanguages: [],
  languageMode: "switcher",
  viewModeLabelLayout: "block",
  enableWidgetSwitching: false,
  enableLogicalBranchSwitching: false,
  enableAlternativePathSwitching: false,
  enableContentLanguageCreation: false,
  enableShPathInLabelTitle: false,
  enableFullLanguageRemoval: false,
  enableInterfaceLanguageSwitcher: true,
  enableContentLanguageSwitcher: true,
  enableTitle: false,
  enableInterfaceLanguageWithShapesLabelsOnly: false,
  enableEditInPlace: false,
  enableViewInPlace: false,
  enableCreateInPlace: false,
  enableFocusNodeEditor: false,
  enableLinksToResources: false,
  enableUndoRedo: false,
  enableSaveWithViolations: false,
  facetChangeMode: "live",
  enableFacetTypeUnion: false,
  enableFacetOptionCounts: false,
  enableMissingShapesGeneration: false,
  enableMissingPropertyNameDereferencing: false,
  enableFacetTextSearchMerging: false,
  enableFacetSearchForAutocomplete: false,
  enableFacetSingleOptionHiding: false,
  enableImageResizing: false,
  enableImageLightbox: false,
  enableExternalRequestApproval: false,
  enableDefaultValuesInViewMode: false,
  mapStyleUrl: "https://tiles.openfreemap.org/styles/bright",
};

export const minimalEnvironmentWithContentLanguages: Omit<
  Environment,
  "scoresGraph" | "shapesGraph" | "dataGraph"
> = {
  ...minimalEnvironment,
  enableContentLanguageCreation: true,
  contentLanguages: ["en-GB", "nl-NL", "fr-FR"],
};

export const testingEnvironment: Omit<Environment, "scoresGraph" | "shapesGraph" | "dataGraph"> = {
  focusNode: ex("focusNode"),
  nodeShapes: [],
  sourcePrefixes: {},
  mode: "edit",
  interfaceLanguage: "en-GB",
  interfaceLocales: {},
  interfaceLanguages: [],
  contentLanguage: "en-GB",
  contentLanguages: [],
  languageMode: "switcher",
  viewModeLabelLayout: "block",
  enableWidgetSwitching: true,
  enableLogicalBranchSwitching: true,
  enableAlternativePathSwitching: true,
  enableContentLanguageCreation: true,
  enableShPathInLabelTitle: true,
  enableFullLanguageRemoval: true,
  enableInterfaceLanguageSwitcher: true,
  enableContentLanguageSwitcher: true,
  enableTitle: false,
  enableInterfaceLanguageWithShapesLabelsOnly: true,
  enableEditInPlace: true,
  enableViewInPlace: true,
  enableCreateInPlace: true,
  enableLinksToResources: true,
  enableUndoRedo: true,
  enableSaveWithViolations: false,
  facetChangeMode: "live",
  enableFacetTypeUnion: true,
  enableFacetOptionCounts: true,
  enableMissingShapesGeneration: false,
  enableMissingPropertyNameDereferencing: false,
  enableFacetTextSearchMerging: false,
  enableFacetSearchForAutocomplete: false,
  enableFacetSingleOptionHiding: false,
  enableImageResizing: false,
  enableImageLightbox: false,
  enableExternalRequestApproval: false,
  enableDefaultValuesInViewMode: false,
};
