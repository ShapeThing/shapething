# @shapething/shacl-renderer

## 2.3.0

### Minor Changes

- f7d8cb9: A `"triples"` mode: every triple of the data graph in one table, also of resources without a type or a shape, to search, edit, add and remove. Objects have the editors of edit mode, and triples in `readOnlyGraph` show read-only. Every edit calls `onSubmit` by itself. `namedGraph` limits it to one named graph.

## 2.2.0

### Minor Changes

- f047e66: `st:AutoCompleteFacet` filters by the values found in the data (or the shape's `sh:in`), searched for by label and picked several at a time. Its picked values now show as chips inside the search field itself, the way `shui:SubClassEditor`'s combobox does, rather than on a row above it.
- 5652e77: A new `st:BlacklistFacet` leaves out every resource that has one of the picked values, searched for by label as in `st:AutoCompleteFacet`. It writes plain SHACL, `sh:not [ sh:in ( … ) ]`; a resource without any value on the path stays.
- f047e66: Exports two building blocks for a host that shows its own `shui:ClassificationRole` chips, so they look and read identically to the renderer's: `ClassificationChip` (with its `Classification` type), the one chip component every value display shares, and `stringToGradient`, the stable per-string gradient it is tinted by (its hue from the string's SHA-256). `ClassificationChip` (and `ValueChip`/`ClassificationChips`) take a new `iriLink` option, false to draw a NamedNode's link icon as a plain, non-interactive mark — for a chip inside a host's own link, such as the Manager's hierarchy tree rows, where a nested `<a>` would be invalid.
- f047e66: A `shui:ClassificationRole` value that is a resource (e.g. a linked concept's own scheme) is now labelled by the shape that describes _it_ — the classification property shape's `sh:node`, or a node shape targeting its `sh:class` — rather than by the enclosing property's value shape. A `skos:ConceptScheme` therefore shows its own `dct:title`/`skos:prefLabel` instead of falling back to its local name. Its chip colour, when no `st:ColorRole` applies, is keyed on the value's IRI rather than its label, so a value reads the same colour in every language (and matches a host's own chips, such as the Manager's hierarchy tree).
- f047e66: A new `st:ConceptSchemeFacet` filters by concept schemes. It shows them as a hierarchy derived from the `skos:broadMatch`/`skos:narrowMatch` links stated between the schemes' own concepts (projected through `skos:inScheme`), writes the picked schemes as `st:schemeIn`, and matches a value that is a picked scheme or any narrower one. Several unrelated picks read as a comma-set (`A, B, C`); a pick together with one of its descendants reads as a trail (`A › B › C`).
- a0fdace: Breaking: `facetsEndpoint` is renamed to `dataEndpoint` (and the web component's `facets-endpoint` attribute to `data-endpoint`), as it is no longer used by facet mode alone. The SPARQL endpoint is queried instead of the data graph by facet mode, by table, calendar and list mode, and for the values of `sh:values` node expressions. A node expression that reads only the loaded resource's own triples (and its blank nodes) is evaluated on the data graph first, unsaved edits included; only the others fall back to the endpoint. `dataEndpoint` is an `RdfSource`: a SPARQL endpoint, a `SparqlEndpointUrl` made with the new `sparqlEndpoint()` (a `URL` whose path ends in `/sparql`), is queried, any other source (RDF text, a file URL, a store) is loaded once and queried locally. A SPARQL endpoint also works for the graph props: with `?default-graph-uri=<graph>` that named graph is loaded whole; without one, as `dataGraph`, the focus node's description is fetched with `@shapething/resource-fetcher`, guided by the shapes graph. `@shapething/resource-fetcher` is now a dependency.
- 3f44c11: New `st:DateViewer`: shows `xsd:date`, `xsd:dateTime`, `xsd:dateTimeStamp`, `xsd:gYear` and `xsd:gYearMonth` values as the interface language writes them ("11 November 1855", "384 BC") instead of their lexical form. It is picked by score for any date value or `sh:datatype`, so generated shapes get it too. A dateTime at midnight reads as a date.
- 1bcf8c2: New `st:EmailEditor`: an email address is typed as such, and stored as a `mailto:` link where the property holds IRIs or as text where it holds strings. It is picked by score for `vcard:hasEmail`, `foaf:mbox` and `schema:email`; any other property asks for it with `shui:editor st:EmailEditor`.
- 6502b08: Facet mode opens on a restored filter shape: `filterGraph` (with `filterShape` naming its root)
  seeds the generated shape, so a filter shape from a previous session renders with its constraints
  already applied instead of the facets starting empty.
- f047e66: `Environment.enableFacetSingleOptionHiding` hides a facet that offers a single option (or none at all): with nothing to choose between, it can only ever narrow to that one value, so it isn't worth a row. Facets report their own option count through the new `FacetWidgetProps.reportOptionCount`, so only option-list facets (`st:CategoryFacet`, `st:AutoCompleteFacet`, `st:SubClassFacet`, `st:ConceptSchemeFacet`) are affected - a range, text search, count or map facet never reports and is never hidden.
- 51b5649: Breaking: the `filterShape` prop is renamed to `filterGraph` and is now an `RdfSource`, like the other graph props. Facet mode's `onSubmit` `dataGraph` is passed as is and narrows at once; any other source (Turtle, a file URL, quads) is loaded first, keeping the previous filter meanwhile. The new `filterShape` prop names the `sh:NodeShape` in `filterGraph` to filter by; unset, `filterGraph` must hold exactly one top-level node shape (an IRI no other shape points to, as facet mode writes it): more than one, or none, is an error instead of a silent pick.
- 2871249: `generate` takes `enableOwlImports`, as the renderer does: `false` leaves `owl:imports` alone, for a caller whose stores already hold them.
- f047e66: `Environment.hiddenClassifications` leaves given classification values out of every value display's `shui:ClassificationRole` chips (and `visibleClassifications` applies the same rule for a host's own chips). An embedder whose whole context is a single concept scheme passes it, so the `skos:inScheme` chip that would repeat on every value is not shown, while memberships of other schemes still are.
- 018b23a: New `highlightGraph` prop (view mode, attribute `highlight-data`): marks the values that are also in this graph, opens the collapsed group or tab they are in and scrolls to the first one. A new graph keeps the page as it is. `ClassificationChips` is exported, with `wrapChip` for a host that puts its own link around each chip, and its "+N" chip can be reached by keyboard.
- 1ea696c: New `enableImageLightbox` environment option (and web component attribute), on by default: a click on an image of `shui:ImageViewer` opens it in a PhotoSwipe lightbox, zooming from the thumbnail, as a gallery of every image on the screen, instead of opening the original in a new tab. Clicks with a modifier key still follow the link. PhotoSwipe is only loaded on the first click. The radius of the image's corners in the lightbox is the `--image-lightbox-radius` custom property on `.pswp` (16px).
- 1ea696c: All images go through one mechanism (`useResizedImage`): the depictions and icons of LabelViewer, AutoCompleteOption, Teaser and RadiosCheckboxesEditor now respect `enableImageResizing` like `shui:ImageViewer`, instead of always going through wsrv.nl. A resized image that fails falls back to the original URL (wsrv.nl redirects there with `default=1`, and the image is retried at its original URL when wsrv.nl itself fails), so images rate limited by their host (such as Wikimedia) are still shown.
- 09332c5: A value made inline in edit mode, by `shui:DetailsEditor` or as a new item of a list, gets the `rdf:type` of its node shape's class target too, as a new resource already did. An empty one still writes nothing.
- dccbdf4: A property shape with SHACL 1.0's path over the members of an `rdf:List`, `sh:path ( ex:authors [ sh:zeroOrMorePath rdf:rest ] rdf:first )`, now renders as the same list a `sh:memberShape` property does: reordering, adding and removing in edit mode, and order and duplicates kept in view mode. The shape's own constraints apply to each member, and `sh:minCount`/`sh:maxCount` limit the length of the list. Validation is unchanged. `rdfToJs`, `jsToRdf`, `shaclToType` and `generate` treat it as an array, named after the property that holds the list. A validation message about one member shows at that member.
- 67698c9: `st:MapViewer` shows a place by its property roles: in its `st:ColorRole` color (or that of its classification, as the calendar does), and a point with its `shui:IconRole` (an Iconify name or an image) or `shui:DepictionRole` in the marker. The popup also has its picture and `shui:DescriptionRole`. Clicking a place follows the link to it, or to the `st:href` of its label.

  `st:mapCluster true` on its property shape shows points of the same `shui:ClassificationRole` value that are close together as one marker with their number, which zooms in on them. The corners of lines and areas are no longer drawn as points.

- a19bc2a: `st:mergeAlternatives` now also works on a property shape itself: view mode shows one value composed from every branch of its `sh:alternativePath`. Every value of a branch counts, joined as a list in the content language. The new `st:mergeTemplate` places the branches in the text (`{n}`, `{n:year}`, optional `[ … ]` sections, with `|` fallbacks such as `[ ({2:year}–{3:year})| (born {2:year})]`), on its own property or on a `shui:LabelRole` one.
- ef525e1: Every modal has its buttons in the same bar at the bottom, in view however long the content is, with Cancel in each that edits something. The "Create new…" modal asks before throwing away what was filled in, and its button says Create instead of Done. Escape no longer closes a modal without asking when the last typed value was not written yet.

  The buttons of a modal are in `.st-modal__actions`; the class each modal had for them, such as `.st-reifiers__actions`, is gone.

- 1bcf8c2: Modals fade in and out together with their backdrop. New exports for a host's own dialogs to leave the same way: `ModalPresence`, `usePresentDialog`, `closeDialog` and `isLeaving`.
- 68667da: Support for `sh:reifierShape` and `sh:reificationRequired`: below each value of such a property its reifiers (RDF 1.2) are in a collapsed list, each opening in a modal rendered through the reifier shape. In edit mode they can be added, edited and removed, with a button named after the shape ("Add proof" for `sh:name "Proof"`). An edited value keeps its reifiers, a removed one takes them along.
- 09332c5: `select` takes SPARQL functions of the caller's own: `select(query, store, {}, { extensionFunctions: { "https://example.org/shout": async ([term]) => … } })`. `focusNodeLabel` is exported, for the label of a resource by the `shui:LabelRole` of its node shapes.
- f047e66: New `st:searchValues`: on a property shape, IRIs `shui:IRIEditor` searches alongside the ones its own data and shapes graphs already hold, for a host handing in IRIs of its own, e.g. the graphs of the project a form is edited in. Unlike `st:suggestedValues`, they are offered only once something is typed, as search results, never as the values shown before that; each bundle comes under the heading its `rdfs:label` names, so a host can group its own source. An item of the list is an IRI, or a bundle `[ rdfs:label "…" ; rdf:value ( … ) ]`.
- f5f5700: A new resource in edit mode gets the `rdf:type` of its node shape's class target (its one `sh:targetClass`, or the shape itself when it is also a class), so it is found through that shape again once saved. That type is read-only in the form. `select()` takes any RDF/JS source, such as a `TextStore` or `LocalStore`, not only an `RdfStore`.
- 71bcbe7: Breaking: the tools (`shaclToType`, `rdfToJs`, `jsToRdf`, `generate`) take an `RdfSource` for `shapesGraph`, `dataGraph` and `scoresGraph`, like the renderer's graph props: a URL, RDF text, quads, a store, or a list of these, loaded the same way, `owl:imports` included. `shaclToType` and `jsToRdf` are now async. `jsToRdf` and `generate` no longer write into the `dataGraph` you pass: a store is copied, and the returned store holds the existing data plus the new resource.
- 3f44c11: `enableMissingShapesGeneration` now also fills a root shape (`nodeShapes`) that declares no target of its own. Such a generic shape gets a property for every predicate of the focus node that it does not cover or ignore (`sh:ignoredProperties`), so one shape can list everything about any resource, whatever its class. Shapes with a target are still filled class by class, as before.
- 86a731f: `st:VerticalTabbedPropertyGroup`: on a narrow screen the tabs are in a row above the panel, scrolling sideways, rather than in a column beside it.
- 3f44c11: View mode lists a property's values alphabetically by the label they are shown with, as the content language sorts ("Épopée" among the E's, "Book 2" before "Book 10"), where before they were in whatever order the data gave. With `st:orderBy` they are still listed by their position, and alphabetically between values that share one or have none. Edit mode is unchanged: without `st:orderBy` its values stay in the order they were added in.

### Patch Changes

- 09332c5: A `mailto:` or `tel:` IRI without a label of its own is shown as its email address or phone number ("info@example.org"), where before it was split into words ("mailto info example org").
- 5652e77: A node shape with `sh:deactivated true` no longer renders when the renderer picks the shapes itself, from the ones that target the focus node.
- e4f5a8a: `st:EditorJsEditor` no longer loses text typed before Editor.js has finished starting up, which could take up to two seconds on a busy page.
- 2871249: `generate` and `jsToRdf` write a text with the content language where the shapes ask for one without a `sh:datatype` on the property itself: with `sh:uniqueLang` or `sh:languageIn`, in a branch of `sh:or`, or because another property with the same predicate is `rdf:langString`. A value of a `sh:or` branch gets the datatype of that branch.
- 523fd8a: `generate` makes data that fits more shapes. A property with `sh:class` and `sh:nodeKind sh:IRI` links to an existing resource, also when it has an `sh:node` for how that resource is shown, and `sh:in` goes before `sh:node`. Values follow `sh:pattern`, `sh:lessThan` and `sh:lessThanOrEquals`, required reifiers are made (`sh:reificationRequired`), and a property whose path can't be written to is skipped instead of failing.
- 99543ed: A form no longer refuses a submit without showing why. An error in a field that isn't on screen now shows: a tab with one is marked, a collapsed group with one has its title in the error colour, and a required field in a drawer group (`st:DrawerPropertyGroup`) shows without a value too. When none of the errors is in sight, submitting opens the tab or group of the first one and focuses its field, and the previous/next error buttons go through all of them.

  The title of a property group that can't be collapsed no longer has a pointer cursor.

- ef525e1: The Dutch interface calls a shape a shape and a resource a resource everywhere, and three messages nothing used are gone.
- b588e46: `select` returned no rows for a `SELECT DISTINCT` over a single triple pattern when the triples are in a named graph: Comunica answers those from the store's index of distinct terms, in the default graph only. It now sees every graph there too, as it does for any other query.
- 1ea696c: `.st-select` inherits the surrounding font, so a native `<select>` styled with it matches the renderer's own selects.
- 91acf50: No more "Cannot update a component (`SettleGate`) while rendering a different component" in the console when a page renders again while a form is loading.
- 338a3f9: The SPARQL editor is a package of its own, `@shapething/sparql-editor`, which `st:SparqlEditor` uses. It accepts SPARQL 1.2 (`<<( … )>>`, `{| … |}`), a completed variable no longer gets a second question mark, and with a `suggest` function it completes the graphs, subjects, predicates and values of your data. A new line follows the indentation of the one before it, one deeper after an open bracket.
- f5f5700: Submitting an edit form decides on the data as it is at that moment. A value typed just before pressing Enter is written first (text fields only wrote on leaving them), and the form is validated afresh instead of trusting the last live validation, which could still describe the form before the edit. Before, typing a required value and pressing Enter or quickly clicking Create did nothing, and a value emptied just before submitting could get through.
- cde62a6: The link icon of a chip, such as that of a `shui:ClassificationRole` value, goes through `resolveLink` like every other link, where before it always opened the IRI itself in a new tab.
- Updated dependencies [338a3f9]
  - @shapething/sparql-editor@0.1.0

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
