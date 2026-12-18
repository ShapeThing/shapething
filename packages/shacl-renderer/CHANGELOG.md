# @shapething/shacl-renderer

## 2.2.0

### Minor Changes

- f047e66: `st:AutoCompleteFacet` filters by the values found in the data (or the shape's `sh:in`), searched for by label and picked several at a time. Its picked values now show as chips inside the search field itself, the way `shui:SubClassEditor`'s combobox does, rather than on a row above it.
- f047e66: Exports two building blocks for a host that shows its own `shui:ClassificationRole` chips, so they look and read identically to the renderer's: `ClassificationChip` (with its `Classification` type), the one chip component every value display shares, and `stringToGradient`, the stable per-string gradient it is tinted by (its hue from the string's SHA-256). `ClassificationChip` (and `ValueChip`/`ClassificationChips`) take a new `iriLink` option, false to draw a NamedNode's link icon as a plain, non-interactive mark — for a chip inside a host's own link, such as the Manager's hierarchy tree rows, where a nested `<a>` would be invalid.
- f047e66: A `shui:ClassificationRole` value that is a resource (e.g. a linked concept's own scheme) is now labelled by the shape that describes _it_ — the classification property shape's `sh:node`, or a node shape targeting its `sh:class` — rather than by the enclosing property's value shape. A `skos:ConceptScheme` therefore shows its own `dct:title`/`skos:prefLabel` instead of falling back to its local name. Its chip colour, when no `st:ColorRole` applies, is keyed on the value's IRI rather than its label, so a value reads the same colour in every language (and matches a host's own chips, such as the Manager's hierarchy tree).
- f047e66: A new `st:ConceptSchemeFacet` filters by concept schemes. It shows them as a hierarchy derived from the `skos:broadMatch`/`skos:narrowMatch` links stated between the schemes' own concepts (projected through `skos:inScheme`), writes the picked schemes as `st:schemeIn`, and matches a value that is a picked scheme or any narrower one. Several unrelated picks read as a comma-set (`A, B, C`); a pick together with one of its descendants reads as a trail (`A › B › C`).
- a0fdace: Breaking: `facetsEndpoint` is renamed to `dataEndpoint` (and the web component's `facets-endpoint` attribute to `data-endpoint`), as it is no longer used by facet mode alone. The SPARQL endpoint is queried instead of the data graph by facet mode, by table, calendar and list mode, and for the values of `sh:values` node expressions. A node expression that reads only the loaded resource's own triples (and its blank nodes) is evaluated on the data graph first, unsaved edits included; only the others fall back to the endpoint. `dataEndpoint` is an `RdfSource`: a SPARQL endpoint, a `SparqlEndpointUrl` made with the new `sparqlEndpoint()` (a `URL` whose path ends in `/sparql`), is queried, any other source (RDF text, a file URL, a store) is loaded once and queried locally. A SPARQL endpoint also works for the graph props: with `?default-graph-uri=<graph>` that named graph is loaded whole; without one, as `dataGraph`, the focus node's description is fetched with `@shapething/resource-fetcher`, guided by the shapes graph. `@shapething/resource-fetcher` is now a dependency.
- 3f44c11: New `st:DateViewer`: shows `xsd:date`, `xsd:dateTime`, `xsd:dateTimeStamp`, `xsd:gYear` and `xsd:gYearMonth` values as the interface language writes them ("11 November 1855", "384 BC") instead of their lexical form. It is picked by score for any date value or `sh:datatype`, so generated shapes get it too. A dateTime at midnight reads as a date.
- 6502b08: Facet mode opens on a restored filter shape: `filterGraph` (with `filterShape` naming its root)
  seeds the generated shape, so a filter shape from a previous session renders with its constraints
  already applied instead of the facets starting empty.
- f047e66: `Environment.enableFacetSingleOptionHiding` hides a facet that offers a single option (or none at all): with nothing to choose between, it can only ever narrow to that one value, so it isn't worth a row. Facets report their own option count through the new `FacetWidgetProps.reportOptionCount`, so only option-list facets (`st:CategoryFacet`, `st:AutoCompleteFacet`, `st:SubClassFacet`, `st:ConceptSchemeFacet`) are affected - a range, text search, count or map facet never reports and is never hidden.
- 51b5649: Breaking: the `filterShape` prop is renamed to `filterGraph` and is now an `RdfSource`, like the other graph props. Facet mode's `onSubmit` `dataGraph` is passed as is and narrows at once; any other source (Turtle, a file URL, quads) is loaded first, keeping the previous filter meanwhile. The new `filterShape` prop names the `sh:NodeShape` in `filterGraph` to filter by; unset, `filterGraph` must hold exactly one top-level node shape (an IRI no other shape points to, as facet mode writes it): more than one, or none, is an error instead of a silent pick.
- f047e66: `Environment.hiddenClassifications` leaves given classification values out of every value display's `shui:ClassificationRole` chips (and `visibleClassifications` applies the same rule for a host's own chips). An embedder whose whole context is a single concept scheme passes it, so the `skos:inScheme` chip that would repeat on every value is not shown, while memberships of other schemes still are.
- 1ea696c: New `enableImageLightbox` environment option (and web component attribute), on by default: a click on an image of `shui:ImageViewer` opens it in a PhotoSwipe lightbox, zooming from the thumbnail, as a gallery of every image on the screen, instead of opening the original in a new tab. Clicks with a modifier key still follow the link. PhotoSwipe is only loaded on the first click. The radius of the image's corners in the lightbox is the `--image-lightbox-radius` custom property on `.pswp` (16px).
- 1ea696c: All images go through one mechanism (`useResizedImage`): the depictions and icons of LabelViewer, AutoCompleteOption, Teaser and RadiosCheckboxesEditor now respect `enableImageResizing` like `shui:ImageViewer`, instead of always going through wsrv.nl. A resized image that fails falls back to the original URL (wsrv.nl redirects there with `default=1`, and the image is retried at its original URL when wsrv.nl itself fails), so images rate limited by their host (such as Wikimedia) are still shown.
- a19bc2a: `st:mergeAlternatives` now also works on a property shape itself: view mode shows one value composed from every branch of its `sh:alternativePath`. Every value of a branch counts, joined as a list in the content language. The new `st:mergeTemplate` places the branches in the text (`{n}`, `{n:year}`, optional `[ … ]` sections, with `|` fallbacks such as `[ ({2:year}–{3:year})| (born {2:year})]`), on its own property or on a `shui:LabelRole` one.
- f047e66: New `st:searchValues`: on a property shape, IRIs `shui:IRIEditor` searches alongside the ones its own data and shapes graphs already hold, for a host handing in IRIs of its own, e.g. the graphs of the project a form is edited in. Unlike `st:suggestedValues`, they are offered only once something is typed, as search results, never as the values shown before that; each bundle comes under the heading its `rdfs:label` names, so a host can group its own source. An item of the list is an IRI, or a bundle `[ rdfs:label "…" ; rdf:value ( … ) ]`.
- f5f5700: A new resource in edit mode gets the `rdf:type` of its node shape's class target (its one `sh:targetClass`, or the shape itself when it is also a class), so it is found through that shape again once saved. That type is read-only in the form. `select()` takes any RDF/JS source, such as a `TextStore` or `LocalStore`, not only an `RdfStore`.
- 71bcbe7: Breaking: the tools (`shaclToType`, `rdfToJs`, `jsToRdf`, `generate`) take an `RdfSource` for `shapesGraph`, `dataGraph` and `scoresGraph`, like the renderer's graph props: a URL, RDF text, quads, a store, or a list of these, loaded the same way, `owl:imports` included. `shaclToType` and `jsToRdf` are now async. `jsToRdf` and `generate` no longer write into the `dataGraph` you pass: a store is copied, and the returned store holds the existing data plus the new resource.
- 3f44c11: `enableMissingShapesGeneration` now also fills a root shape (`nodeShapes`) that declares no target of its own. Such a generic shape gets a property for every predicate of the focus node that it does not cover or ignore (`sh:ignoredProperties`), so one shape can list everything about any resource, whatever its class. Shapes with a target are still filled class by class, as before.
- 3f44c11: View mode lists a property's values alphabetically by the label they are shown with, as the content language sorts ("Épopée" among the E's, "Book 2" before "Book 10"), where before they were in whatever order the data gave. With `st:orderBy` they are still listed by their position, and alphabetically between values that share one or have none. Edit mode is unchanged: without `st:orderBy` its values stay in the order they were added in.

### Patch Changes

- 1ea696c: `.st-select` inherits the surrounding font, so a native `<select>` styled with it matches the renderer's own selects.
- f5f5700: Submitting an edit form decides on the data as it is at that moment. A value typed just before pressing Enter is written first (text fields only wrote on leaving them), and the form is validated afresh instead of trusting the last live validation, which could still describe the form before the edit. Before, typing a required value and pressing Enter or quickly clicking Create did nothing, and a value emptied just before submitting could get through.

## 2.1.0

### Minor Changes

- **Notable changes in behaviour and types**

  - `Environment.focusNode` and `SubmitResult.focusNode` are widened to `NamedNode | BlankNode`. Blank focus nodes (for example an inline `sh:property [ ... ]`) are now supported, and the focus node editor is hidden for them. TypeScript code that assumes a `NamedNode` needs a type guard.
  - The first paint is now held for up to 3 s until the form settles. A new `settleTimeout` prop controls this; `0` disables it.
  - Edit mode shows validation errors straight away for existing (not new) resources.
  - `enableImageResizing` now defaults to `true`, so `shui:ImageViewer` loads remote images resized through wsrv.nl, or as Wikimedia Commons thumbnails.
  - `@comunica/query-sparql` moved from 4 to 5. Federated queries now go to the endpoint as one request instead of a `SERVICE` block.

  **Features**

  - New `ShaclRenderer` props:
    - `className` for the mode root.
    - `loadingIndicator`: a custom node, or `null` to hide the spinner.
    - `resolveLink`, to rewrite or intercept every link a viewer renders.
  - `Link`, `LinkAttributes` and `ResolveLink` are exported from the widget SDK, so links in custom viewers also go through `resolveLink`.
  - `makeReactive`, `transact` and `untracked` are exported. A reactive store passed as `dataGraph` is used live instead of being copied.
  - New `st:dirty` constraint (`st:DirtyConstraintComponent`). It checks whether the data differs from what the form opened with, for example to block submitting an unchanged form.
  - New `st:href` makes a property's values link to a path-resolved href in view mode.
  - New `st:cssClass` on property shapes and property groups.
  - New `st:imageWidth` for `ImageViewer` and `st:mapMaxZoom` for `MapViewer`.
  - New `st:collapsed` lets `st:CollapsiblePropertyGroup` start closed.
  - `viewModeLabelLayout: "columns"` aligns labels and values in two columns.
  - `enableDefaultValuesInViewMode` shows `sh:defaultValue` for missing values in view mode, for display only.
  - `enablePropertyShapeSources` adds a debug tooltip that lists the merged property shapes behind each property.
  - ErrorNavigator in edit mode: previous and next error buttons (en-GB and nl-NL).
  - `shui:DescriptionRole` is supported. `st:DescriptionRole` is deprecated but kept as an alias. `rdf:HTML` descriptions are flattened to plain text on Teaser cards.
  - `shui:IconRole` is supported in LabelViewer, AutoCompleteOption and Teaser.
  - A value can have several `shui:ClassificationRole` chips; extra ones collapse into a "+N" chip.
  - The web component gains the attributes `enablePropertyShapeSources`, `enableImageResizing` and `enableDefaultValuesInViewMode`.

  **Fixes**

  - `sh:class` and `sh:node` violations are no longer reported for federated (`SERVICE`) values that have no local triples.
  - An `rdf:langString` datatype now creates a language-tagged empty literal.
  - `jsToRdf` treats `sh:rootClass` and `sh:nodeKind sh:IRI` as resource-valued.
  - `generate()` adds `rdf:type` for target classes and respects `sh:uniqueLang`.
  - An unsupported BCP47 tag (for example `be-tarask`) no longer makes the whole environment fail.
  - Facet widgets are remounted when the type is switched, which clears stale filter text.
  - Keyboard and accessibility fixes in the FacetSearchModal, AutoCompleteEditor, EnumSelectEditor, IconifyEditor, AddressEditor and PropertyPathEditor listboxes.
  - An empty view-mode header is no longer rendered. The language-switcher header is hidden when there is nothing to switch.
  - `shacl-to-type` indents nested object types correctly.
  - Validation messages use the shape's own parameters (for example "Must be at least 20").
