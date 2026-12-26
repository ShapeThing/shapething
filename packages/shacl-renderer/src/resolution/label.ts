import { bestByLanguage } from "@/helpers/bestByLanguage.ts";
import { memoByShapes } from "@/structure/shapeMemo.ts";
import { hslToHex } from "@/helpers/colorBuckets.ts";
import { dedupeTerms } from "@/helpers/dedupeTerms.ts";
import { descriptionText } from "@/helpers/descriptionText.ts";
import { factory } from "@/helpers/factory.ts";
import { isAbstract } from "@/helpers/isAbstract.ts";
import { localNameLabel } from "@/helpers/localNameLabel.ts";
import { rdf, rdfs, sh, shui, st, xsd } from "@/helpers/namespaces.ts";
import { termKey } from "@/helpers/termKey.ts";
import language, { configuredLanguages, effectiveLanguages } from "@/resolution/language.ts";
import { composeAlternatives } from "@/resolution/composeAlternatives.ts";
import { getLabelPreference } from "@/resolution/globalConfiguration.ts";
import { parsePropertyPath, type PropertyPath } from "@/structure/paths/parsePropertyPath.ts";
import { walkPropertyPath } from "@/structure/paths/walkPropertyPath.ts";
import type { PropertyUIElement } from "@/structure/PropertyUIElement.ts";
import { orderedValues } from "@/structure/orderedValues.ts";
import type { BCP47, LanguageRange } from "@/types/BCP47.ts";
import {
  descendantClasses,
  shapesForClass,
  shapesTargetingClass,
  withSuperClassShapes,
} from "@/resolution/targets.ts";
import type { Literal, NamedNode, Quad_Subject, Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";

type PropertyLabelOptions = {
  term: Term;
  propertyShape: PropertyUIElement;
  languages?: BCP47[];
  // Gates 8.2.2 step 1 (the property shape's own configured label-predicate value, e.g. sh:name).
  // True only when `term` IS propertyShape's own sh:path terminal predicate (see
  // PropertyUIElement.label()). Other callers (e.g. WidgetSwitcher labeling widget IRIs,
  // SubClassEditor labeling class/root nodes and chip values) reuse propertyLabel purely for steps
  // 2-5 - term/graph label lookup + local-name fallback - using propertyShape only as graph/language
  // context; folding step 1 in unconditionally there would incorrectly surface the enclosing
  // property's own sh:name instead of `term`'s.
  isPropertyPath?: boolean;
};

type LabelPreferenceContext = "propertyShape" | "term" | "group";

// Label property resolution (8.2.1): shui:labelPreference, when configured, is applied uniformly
// across every step that consults it. The *default* (when unconfigured) is context-dependent -
// sh:name for a property shape's own metadata (propertyLabel step 1, and branchLabel's equivalent),
// rdfs:label for describing a predicate/value-node IRI's own vocabulary term (propertyLabel steps
// 2-3, valueNodeLabel steps 3-4). A sh:PropertyGroup's label is spec'd (8.7) as rdfs:label, checked
// first, but sh:name is tried as a second fallback since shapes in the wild commonly (if
// out-of-spec) reuse sh:name on a group the way they do on a property shape.
export function effectiveLabelPredicates(
  shapesGraph: RdfStore,
  context: LabelPreferenceContext,
): PropertyPath[] {
  const configured = getLabelPreference(shapesGraph);
  if (configured.length > 0) return configured;
  if (context === "propertyShape") {
    return [{ type: "predicate", predicate: sh("name") }];
  }
  if (context === "group") {
    return [
      { type: "predicate", predicate: rdfs("label") },
      { type: "predicate", predicate: sh("name") },
    ];
  }
  return [{ type: "predicate", predicate: rdfs("label") }];
}

type GroupLabelOptions = {
  node: Term;
  shapesGraph: RdfStore;
  languages?: BCP47[];
};

/**
 * A sh:PropertyGroup node's own label: its configured label-predicate value(s) (rdfs:label per
 * spec 8.7, then sh:name as an out-of-spec fallback, or shui:labelPreference if configured),
 * best-matching language, falling back to its local name - the group equivalent of propertyLabel's
 * steps 1/4/5. A group is shape metadata only, not an ontology property/value-node with data-graph
 * labels of its own, so there's no data-graph step to run here.
 */
export function groupLabel({
  node,
  shapesGraph,
  languages,
}: GroupLabelOptions): string | undefined {
  const effLanguages = configuredLanguages(shapesGraph, languages ?? []);

  for (const path of effectiveLabelPredicates(shapesGraph, "group")) {
    if (path.type !== "predicate") continue;
    const literal = language(
      shapesGraph
        .getQuads(node, path.predicate)
        .map((quad) => quad.object)
        .filter((value): value is Literal => value.termType === "Literal"),
      effLanguages,
    );
    if (literal) return literal.value;
  }

  return undefined;
}

/**
 * A sh:PropertyGroup node's own label: its configured label-predicate value(s) (rdfs:label per
 * spec 8.7, then sh:name as an out-of-spec fallback, or shui:labelPreference if configured),
 * best-matching language, falling back to its local name - the group equivalent of propertyLabel's
 * steps 1/4/5. A group is shape metadata only, not an ontology property/value-node with data-graph
 * labels of its own, so there's no data-graph step to run here.
 */
export function groupDescription({
  node,
  shapesGraph,
  languages,
}: GroupLabelOptions): string | undefined {
  const effLanguages = configuredLanguages(shapesGraph, languages ?? []);

  for (const path of effectiveDescriptionPredicates()) {
    if (path.type !== "predicate") continue;
    const literal = language(
      shapesGraph
        .getQuads(node, path.predicate)
        .map((quad) => quad.object)
        .filter((value): value is Literal => value.termType === "Literal"),
      effLanguages,
    );
    if (literal) return literal.value;
  }
  return undefined;
}

type OntologyLabelOptions = {
  term: Term;
  propertyShape: PropertyUIElement;
  languages?: BCP47[];
};

/**
 * propertyLabel()'s steps 2-4 alone: P's own configured label path(s), DATA graph then SHAPES
 * graph then scoresGraph - no step 1 (the enclosing property shape's own sh:name) and, unlike
 * propertyLabel() itself, no final local-name fallback. Returns undefined rather than falling back
 * so a caller can tell "no real ontology label" apart from "the label happens to read the same as
 * the local name" (e.g. ex:parent's own rdfs:label is literally "parent" - a string-equality check
 * against localName() would wrongly treat that as no label at all). Exported for exactly that kind
 * of caller: one that wants propertyLabel()'s ontology lookup but its own, more useful fallback
 * when nothing is found (e.g. PropertyAutoComplete falling back to a prefixed IRI, not a bare local
 * name, when picking an arbitrary predicate/class IRI that has no shape of its own to speak of).
 */
export function ontologyLabel({
  term,
  propertyShape,
  languages,
}: OntologyLabelOptions): string | undefined {
  const { scoresGraph, shapesGraph, dataGraph } = propertyShape;
  const graphLabel = graphTermLabel({ term, shapesGraph, dataGraph, languages });
  if (graphLabel) return graphLabel;

  // Non-spec extension: scoresGraph (e.g. a widget registry entry's own rdfs:label) - tried after
  // the spec's own data/shapes-graph steps, before falling back to the local name.
  const scoresLabel = language(
    scoresGraph.getQuads(term, rdfs("label")).map(({ object }) => object as Literal),
    configuredLanguages(shapesGraph, languages ?? []),
  );
  if (scoresLabel) return scoresLabel.value;

  return undefined;
}

/**
 * A term's own description: its rdfs:comment in the DATA graph, then the SHAPES graph, then
 * scoresGraph (e.g. a widget registry entry's own rdfs:comment), best-matching language - the
 * description counterpart of ontologyLabel, for a picker listing terms (such as widgets) that have
 * no shui:DescriptionRole of their own to resolve.
 */
export function ontologyDescription({
  term,
  propertyShape,
  languages,
}: OntologyLabelOptions): string | undefined {
  const { scoresGraph, shapesGraph, dataGraph } = propertyShape;
  const effLanguages = configuredLanguages(shapesGraph, languages ?? []);
  for (const graph of [dataGraph, shapesGraph, scoresGraph]) {
    const literal = language(
      graph
        .getQuads(term as Quad_Subject, rdfs("comment"))
        .map(({ object }) => object)
        .filter((object): object is Literal => object.termType === "Literal"),
      effLanguages,
    );
    if (literal) return literal.value;
  }
  return undefined;
}

type GraphTermLabelOptions = {
  term: Term;
  shapesGraph: RdfStore;
  // Omitted when the data and the shapes live in one store (e.g. a shapes editor).
  dataGraph?: RdfStore;
  languages?: BCP47[];
};

/**
 * 8.2.2 steps 2-3 on a bare term: its configured label path(s) (shui:labelPreference, default
 * rdfs:label), DATA graph then SHAPES graph, best-matching language. No local-name fallback - see
 * ontologyLabel, which adds the scoresGraph step on top of this for a PropertyUIElement.
 */
export function graphTermLabel({
  term,
  shapesGraph,
  dataGraph,
  languages,
}: GraphTermLabelOptions): string | undefined {
  // Chrome (a label), not content - deliberately excludes sh:languageIn, see configuredLanguages.
  const effLanguages = configuredLanguages(shapesGraph, languages ?? []);
  const termLabelPaths = effectiveLabelPredicates(shapesGraph, "term");

  // 2. DATA graph, subject P, configured label path(s) - checked before the shapes graph (order
  // matters, per 8.2.2). Predicate-list-then-language-select: the first configured path with ANY
  // matching literal wins, rather than merging every path's candidates before language-selecting
  // across all of them - a higher-priority label predicate (e.g. skos:prefLabel) should win even if
  // only available in a non-preferred language, rather than losing to a lower-priority predicate
  // that happens to have a better-matching language.
  // 3. SHAPES graph, subject P, configured label path(s).
  const graphs = dataGraph && dataGraph !== shapesGraph ? [dataGraph, shapesGraph] : [shapesGraph];
  for (const graph of graphs) {
    for (const path of termLabelPaths) {
      const literal = language(
        walkPropertyPath(path, term, graph).filter((v): v is Literal => v.termType === "Literal"),
        effLanguages,
      );
      if (literal) return literal.value;
    }
  }

  return undefined;
}

// 8.2.2 Property Labels
export function propertyLabel({
  term,
  propertyShape,
  languages,
  isPropertyPath,
}: PropertyLabelOptions): string {
  const { shapesGraph } = propertyShape;
  // Chrome (a label), not content - deliberately excludes sh:languageIn, see configuredLanguages.
  const effLanguages = configuredLanguages(shapesGraph, languages ?? []);

  // 1. The property shape's own configured label-predicate value(s) - shape-local metadata, so only
  // "predicate"-typed configured paths apply (a complex path can't be read as direct shape metadata).
  //
  // Deliberate divergence from the spec's literal step order: a strict language match only (or a
  // language-less value - see bestByLanguage's `strict` option), not PropertyUIElement.get()'s usual
  // loose "fall back to whatever language is there" behavior. sh:name is authored per shape and often
  // only translated into some languages, while the ontology's own rdfs:label (steps 2/3 below) may
  // cover a language sh:name doesn't - silently accepting a wrong-language sh:name here would
  // permanently hide a better-matching ontology label behind it. Any wrong-language value found here
  // is kept as `fallbackPropertyShapeValue` and only used once the ontology has also had its chance
  // (see the bottom of this function), so a translated ontology term still wins, but a shape that
  // simply has no ontology label at all still shows *something* better than the raw local name.
  const own = isPropertyPath
    ? propertyShapeOwnLabel(
        shapesGraph,
        (predicate) => orderedValues(propertyShape, predicate),
        effLanguages,
      )
    : {};
  if (own.match !== undefined) return own.match;
  const fallbackPropertyShapeValue = own.fallback;

  // 2-4. The ontology's own label for P, across data graph / shapes graph / scoresGraph.
  const ontology = ontologyLabel({ term, propertyShape, languages });
  if (ontology) return ontology;

  // The ontology (steps 2-4) had nothing in any language either - a wrong-language sh:name is still
  // more useful than the raw local name, so restore the value step 1 set aside above.
  if (fallbackPropertyShapeValue) return fallbackPropertyShapeValue;

  // 4/5. Local-name resolution of P (or, for a non-IRI/complex term, its own value), humanized by
  // splitting into words at camelCase/acronym and letter-digit boundaries.
  return localNameLabel(term) ?? term.value;
}

// propertyLabel's step 1, shared with propertyShapeLabel: the property shape's own configured
// label-predicate value(s), as a strict language `match`, else a wrong-language `fallback` to use
// only once the ontology has had its chance too (see propertyLabel for why).
function propertyShapeOwnLabel(
  shapesGraph: RdfStore,
  valuesOf: (predicate: NamedNode) => Term[],
  languages: LanguageRange[],
): { match?: string; fallback?: string } {
  let fallback: string | undefined;
  for (const path of effectiveLabelPredicates(shapesGraph, "propertyShape")) {
    if (path.type !== "predicate") continue;
    const values = valuesOf(path.predicate);
    const value = bestByLanguage(values, languages, { strict: true });
    if (value) return { match: value.value };
    fallback ??= bestByLanguage(values, languages)?.value;
  }
  return { fallback };
}

type PropertyShapeLabelOptions = {
  propertyShape: Term;
  shapesGraph: RdfStore;
  dataGraph?: RdfStore;
  languages?: BCP47[];
};

/**
 * propertyLabel() for a bare property shape node rather than a PropertyUIElement: its own
 * configured label (default sh:name), else its sh:path's ontology label (graphTermLabel), else a
 * wrong-language own label, else its path's humanized local name. Undefined only for a complex
 * (blank node) path with no label at all.
 */
export function propertyShapeLabel({
  propertyShape,
  shapesGraph,
  dataGraph,
  languages,
}: PropertyShapeLabelOptions): string | undefined {
  const effLanguages = configuredLanguages(shapesGraph, languages ?? []);
  const valuesOf = (predicate: NamedNode) =>
    shapesGraph.getQuads(propertyShape, predicate).map(({ object }) => object);

  const own = propertyShapeOwnLabel(shapesGraph, valuesOf, effLanguages);
  if (own.match !== undefined) return own.match;

  const path = valuesOf(sh("path"))[0];
  const ontology = path && graphTermLabel({ term: path, shapesGraph, dataGraph, languages });
  return ontology || own.fallback || (localNameLabel(path) ?? undefined);
}

type PropertyDescriptionOptions = {
  term: Term;
  propertyShape: PropertyUIElement;
  languages?: BCP47[];
};

function effectiveDescriptionPredicates(): PropertyPath[] {
  return [
    { type: "predicate", predicate: sh("description") },
    { type: "predicate", predicate: rdfs("comment") },
  ];
}

/**
 * A property's description/help text, mirroring propertyLabel()'s own divergence from a literal
 * spec step order: the property shape's own configured description value (sh:description by
 * default) only if it has a value in the interface language being rendered, otherwise the ontology
 * property the path targets (rdfs:comment by default), otherwise sh:description again in whatever
 * language it does have. Unlike propertyLabel(), there's no local-name fallback - a property simply
 * has no description when nothing matches, which is fine since callers only render it when truthy.
 */
export function propertyDescription({
  term,
  propertyShape,
  languages,
}: PropertyDescriptionOptions): string | undefined {
  const { shapesGraph, dataGraph } = propertyShape;
  // Chrome (a label), not content - deliberately excludes sh:languageIn, see configuredLanguages.
  const effLanguages = configuredLanguages(shapesGraph, languages ?? []);

  let fallbackPropertyShapeValue: string | undefined;
  for (const path of effectiveDescriptionPredicates()) {
    if (path.type !== "predicate") continue;
    const values = orderedValues(propertyShape, path.predicate);
    const value = bestByLanguage(values, effLanguages, { strict: true });
    if (value) return value.value;
    fallbackPropertyShapeValue ??= bestByLanguage(values, effLanguages)?.value;
  }

  const termDescriptionPaths = effectiveDescriptionPredicates();

  for (const path of termDescriptionPaths) {
    const literal = language(
      walkPropertyPath(path, term, dataGraph).filter((v): v is Literal => v.termType === "Literal"),
      effLanguages,
    );
    if (literal) return literal.value;
  }

  for (const path of termDescriptionPaths) {
    const literal = language(
      walkPropertyPath(path, term, shapesGraph).filter(
        (v): v is Literal => v.termType === "Literal",
      ),
      effLanguages,
    );
    if (literal) return literal.value;
  }

  return fallbackPropertyShapeValue;
}

type ValueNodeLabelOptions = {
  term: Term;
  propertyShape: PropertyUIElement;
  languages?: BCP47[];
  // The node shapes to read shui:LabelRole paths from, instead of propertyShape's own value node
  // shapes (its sh:node/sh:class). For a value that is not of the property's class - a
  // shui:ClassificationRole landing on a concept scheme - whose own shape is what labels it.
  labelRoleNodeShapes?: Quad_Subject[];
};

/**
 * The node shape(s) describing a property's value: its own explicit sh:node, unioned with any
 * node shape in shapesGraph that targets its sh:class via sh:targetClass (see resolution/
 * targets.ts's shapesTargetingClass) - so a property that only declares sh:class still resolves to
 * a real shape to render/label a referenced value against, without redundantly restating sh:node.
 * Shared by propertyPathsByRole below and anything else that needs to know which shape governs a
 * referenced resource's own fields (e.g. editInPlace/createInPlace).
 */
export function valueNodeShapes(propertyShape: PropertyUIElement): Quad_Subject[] {
  return memoByShapes(propertyShape, "valueNodeShapes", () =>
    computeValueNodeShapes(propertyShape),
  );
}

function computeValueNodeShapes(propertyShape: PropertyUIElement): Quad_Subject[] {
  const { shapesGraph } = propertyShape;
  const explicitNodes = propertyShape.get(sh("node")) as Quad_Subject[];
  const classNodes = propertyShape
    .get(sh("class"))
    .flatMap((classIri) => shapesTargetingClass(classIri, shapesGraph));
  return [...explicitNodes, ...classNodes];
}

/**
 * Whether a reference-picking widget (InstancesSelectEditor/AutoCompleteEditor) can offer its
 * "Create new…" option for this property: it needs a sh:class to type the new instance with, and a
 * valueNodeShapes shape to open the new instance's own fields against - without one, all that could
 * be created is a bare, label-less urn:uuid the user can't do anything further with.
 */
export function canCreateInPlace(propertyShape: PropertyUIElement): boolean {
  return createInPlaceOptions(propertyShape).length > 0;
}

/**
 * One kind of new instance "Create new…" can mint for a property: the rdf:type(s) it starts with
 * and the node shape(s) its own fields are rendered against.
 */
export type CreateInPlaceOption = {
  classes: NamedNode[];
  nodeShapes: Quad_Subject[];
};

/**
 * Every kind of new instance "Create new…" can offer for `propertyShape` - see canCreateInPlace.
 * Normally exactly one: an instance typed with every sh:class at once (they're conjunctive), its
 * fields from valueNodeShapes. A dash:abstract sh:class can't be instantiated directly (see
 * helpers/isAbstract.ts), so it's replaced by a choice instead: one option per concrete subclass
 * (of every abstract sh:class, when there's more than one), each with that subclass's own shapes
 * plus the inherited ones (withSuperClassShapes). Empty when there's nothing to type a new instance
 * with, or no shape describing its fields.
 */
export function createInPlaceOptions(propertyShape: PropertyUIElement): CreateInPlaceOption[] {
  const { shapesGraph, dataGraph } = propertyShape;
  const graphs = [shapesGraph, dataGraph];
  const shClasses = propertyShape
    .get(sh("class"))
    .filter((classIri): classIri is NamedNode => classIri.termType === "NamedNode");
  if (shClasses.length === 0) return [];

  const abstractClasses = shClasses.filter((classIri) => isAbstract(classIri, graphs));
  if (abstractClasses.length === 0) {
    const nodeShapes = valueNodeShapes(propertyShape);
    return nodeShapes.length > 0 ? [{ classes: shClasses, nodeShapes }] : [];
  }

  const concreteClasses = shClasses.filter((classIri) => !isAbstract(classIri, graphs));
  const subclassesOfEveryAbstractClass = abstractClasses
    .map((classIri) => descendantClasses(classIri, graphs).slice(1))
    .reduce((acc, subclasses) =>
      acc.filter((candidate) => subclasses.some((other) => other.equals(candidate))),
    );
  const explicitNodes = propertyShape.get(sh("node")) as Quad_Subject[];

  return subclassesOfEveryAbstractClass
    .filter(
      (candidate): candidate is NamedNode =>
        candidate.termType === "NamedNode" && !isAbstract(candidate, graphs),
    )
    .map((candidate) => ({
      classes: [candidate, ...concreteClasses],
      nodeShapes: withSuperClassShapes(
        dedupeTerms([
          ...explicitNodes,
          ...shapesForClass(candidate, shapesGraph),
          ...valueNodeShapes(propertyShape),
        ]) as Quad_Subject[],
        shapesGraph,
        dataGraph,
      ),
    }))
    .filter((option) => option.nodeShapes.length > 0);
}

/**
 * The property paths (sh:path) of every property shape on one of propertyShape's valueNodeShapes
 * that's annotated shui:propertyRole `role`. Exported (not just used internally by the three spec
 * roles below) since it's also the mechanism a non-spec, ShapeThing-original role reuses - e.g.
 * st:MapViewer's st:GeoRole (see its own geometry.ts), marking which property holds a value's
 * geometry the same way shui:LabelRole marks which one holds its label.
 */
export function propertyPathsByRole(
  propertyShape: PropertyUIElement,
  role: NamedNode,
): PropertyPath[] {
  return memoByShapes(propertyShape, `propertyPathsByRole ${role.value}`, () =>
    propertyPathsByRoleForNodeShapes(
      valueNodeShapes(propertyShape),
      propertyShape.shapesGraph,
      role,
    ),
  );
}

/**
 * The role-matching half of propertyPathsByRole, taken as plain node shapes rather than derived
 * from a propertyShape's own sh:node/sh:class - shared with colorRolePropertyPaths below, which
 * looks up its node shapes a different way (a value's own rdf:type, not a property's configured
 * class - see ownClassNodeShapes).
 */
function propertyPathsByRoleForNodeShapes(
  nodeShapes: Quad_Subject[],
  shapesGraph: RdfStore,
  role: NamedNode,
): PropertyPath[] {
  return nodeShapes.flatMap((node) =>
    shapesGraph
      .getQuads(node, sh("property"))
      .filter(
        ({ object: property }) =>
          shapesGraph.getQuads(property, shui("propertyRole"), role).length > 0,
      )
      .map(({ object: property }) => parsePropertyPath(property, shapesGraph))
      .filter((path): path is PropertyPath => path !== null),
  );
}

/**
 * The property paths (sh:path) of every property shape on `propertyShape`'s sh:node (or on any
 * node shape targeting its sh:class via sh:targetClass) that's annotated shui:propertyRole
 * shui:LabelRole - i.e. what to walk from a value node to find its display label. Shared by
 * valueNodeLabel (walks the path per value) and anything that instead needs the path itself, e.g.
 * to build a SPARQL query (see structure/paths/toSparql.ts).
 */
export function labelRolePropertyPaths(propertyShape: PropertyUIElement): PropertyPath[] {
  return propertyPathsByRole(propertyShape, shui("LabelRole"));
}

type LabelRolePath = {
  path: PropertyPath;
  mergeAlternatives: boolean;
  // st:mergeTemplate, in every language it is given in.
  mergeTemplates: Term[];
};

/**
 * Same match as labelRolePropertyPaths, but paired with each property shape's own
 * st:mergeAlternatives flag - a ShapeThing-original, non-spec escape hatch that opts one
 * sh:alternativePath-typed LabelRole path into "combine every branch" behavior (see
 * composeAlternatives), shaped by an optional st:mergeTemplate, instead of sh:alternativePath's real SHACL meaning (the first branch
 * with a value wins). Kept as a plain sibling triple on the property shape rather than folded into
 * the sh:path expression itself, so sh:path stays a spec-legal path expression shacl-engine can
 * still validate the property against.
 */
function labelRolePathEntries(propertyShape: PropertyUIElement): LabelRolePath[] {
  return memoByShapes(propertyShape, "labelRolePathEntries", () =>
    computeLabelRolePathEntries(propertyShape),
  );
}

function computeLabelRolePathEntries(propertyShape: PropertyUIElement): LabelRolePath[] {
  return labelRolePathEntriesForNodeShapes(
    valueNodeShapes(propertyShape),
    propertyShape.shapesGraph,
  );
}

// computeLabelRolePathEntries' match, for node shapes the caller has directly rather than derived
// from a property shape's own sh:node/sh:class - e.g. the shapes describing a ClassificationRole
// value (see classificationRolePropertyShapes).
function labelRolePathEntriesForNodeShapes(
  nodeShapes: Quad_Subject[],
  shapesGraph: RdfStore,
): LabelRolePath[] {
  return nodeShapes.flatMap((node) =>
    shapesGraph
      .getQuads(node, sh("property"))
      .filter(
        ({ object: property }) =>
          shapesGraph.getQuads(property, shui("propertyRole"), shui("LabelRole")).length > 0,
      )
      .flatMap(({ object: property }) => {
        const path = parsePropertyPath(property, shapesGraph);
        if (!path) return [];
        return [
          {
            path,
            mergeAlternatives: hasMergeAlternatives(property, shapesGraph),
            mergeTemplates: mergeTemplates(property, shapesGraph),
          },
        ];
      }),
  );
}

/**
 * The property paths (sh:path) of every property shape on `propertyShape`'s sh:node (or on any
 * node shape targeting its sh:class via sh:targetClass) that's annotated shui:propertyRole
 * shui:DepictionRole - i.e. what to walk from a value node to find an image representing it.
 * Mirrors labelRolePropertyPaths.
 */
export function depictionRolePropertyPaths(propertyShape: PropertyUIElement): PropertyPath[] {
  return propertyPathsByRole(propertyShape, shui("DepictionRole"));
}

/**
 * The property paths (sh:path) of every property shape on `propertyShape`'s sh:node (or on any
 * node shape targeting its sh:class via sh:targetClass) that's annotated shui:propertyRole
 * shui:ClassificationRole - secondary, disambiguating info shown alongside the main LabelRole label
 * (e.g. a pseudonym next to a person's name, or a linked concept's own scheme). The path may end on
 * a literal directly or on a resource - see valueNodeClassifications for how the latter then gets
 * its own label resolved. Mirrors labelRolePropertyPaths.
 */
export function classificationRolePropertyPaths(propertyShape: PropertyUIElement): PropertyPath[] {
  return propertyPathsByRole(propertyShape, shui("ClassificationRole"));
}

// valueNodeShapes' computation, for a property shape the caller holds as a plain term rather than a
// PropertyUIElement: its explicit sh:node, plus the node shapes targeting its sh:class.
function valueNodeShapesOfProperty(property: Term, shapesGraph: RdfStore): Quad_Subject[] {
  return [
    ...shapesGraph.getQuads(property as Quad_Subject, sh("node")).map(({ object }) => object),
    ...shapesGraph
      .getQuads(property as Quad_Subject, sh("class"))
      .flatMap(({ object }) => shapesTargetingClass(object, shapesGraph)),
  ] as Quad_Subject[];
}

/**
 * The shui:ClassificationRole property shapes on propertyShape's own value node shapes, each with
 * the path from V to its value and the node shape(s) describing that value (the classification
 * property shape's own sh:node, or a shape targeting its sh:class). A classification value is often
 * of a wholly different class than the enclosing property's (a concept's skos:inScheme lands on a
 * skos:ConceptScheme), so its label is resolved against these, not propertyShape's value shapes.
 */
function classificationRolePropertyShapes(propertyShape: PropertyUIElement): {
  path: PropertyPath;
  valueNodeShapes: Quad_Subject[];
}[] {
  return memoByShapes(propertyShape, "classificationRolePropertyShapes", () =>
    computeClassificationRolePropertyShapes(propertyShape),
  );
}

function computeClassificationRolePropertyShapes(propertyShape: PropertyUIElement): {
  path: PropertyPath;
  valueNodeShapes: Quad_Subject[];
}[] {
  const { shapesGraph } = propertyShape;
  return valueNodeShapes(propertyShape).flatMap((node) =>
    shapesGraph
      .getQuads(node, sh("property"))
      .filter(
        ({ object: property }) =>
          shapesGraph.getQuads(property, shui("propertyRole"), shui("ClassificationRole")).length >
          0,
      )
      .flatMap(({ object: property }) => {
        const path = parsePropertyPath(property, shapesGraph);
        if (!path) return [];
        return [{ path, valueNodeShapes: valueNodeShapesOfProperty(property, shapesGraph) }];
      }),
  );
}

/**
 * The property paths (sh:path) of every property shape on `propertyShape`'s sh:node (or on any
 * node shape targeting its sh:class via sh:targetClass) that's annotated shui:propertyRole
 * shui:DescriptionRole - a longer, free-text summary of a value (e.g. a chef's own biography), as
 * opposed to LabelRole's short display name. Also matches st:DescriptionRole, the ShapeThing-original
 * role that predates the spec's own and is kept as a deprecated alias so existing shapes keep
 * working. Mirrors labelRolePropertyPaths/depictionRolePropertyPaths.
 */
export function descriptionRolePropertyPaths(propertyShape: PropertyUIElement): PropertyPath[] {
  return [
    ...propertyPathsByRole(propertyShape, shui("DescriptionRole")),
    ...propertyPathsByRole(propertyShape, st("DescriptionRole")),
  ];
}

/**
 * Every node shape in `shapesGraph` that sh:targetClasses one of `term`'s own rdf:type values in
 * `dataGraph` - what `term` is actually asserted to BE, as opposed to valueNodeShapes' "what a
 * property declares its values look like" (propertyShape's own sh:node/sh:class). Needed because a
 * ClassificationRole/CategoryFacet value can land on a resource of a wholly different class than
 * the enclosing property's own sh:class - e.g. skos:inScheme landing on a skos:ConceptScheme, not
 * another skos:Concept - so st:ColorRole (below) has to be looked up off the value's own type, not
 * the property's. No subclass walk (unlike shaclInstancesOfClass's reverse direction): `term` is
 * matched only against a shape's literal sh:targetClass, not its ancestors.
 */
function ownClassNodeShapes(
  term: Term,
  dataGraph: RdfStore,
  shapesGraph: RdfStore,
): Quad_Subject[] {
  const classes = dataGraph.getQuads(term as Quad_Subject, rdf("type")).map((quad) => quad.object);
  return dedupeTerms(
    classes.flatMap((classIri) => shapesTargetingClass(classIri, shapesGraph)),
  ) as Quad_Subject[];
}

/**
 * The property paths (sh:path) of every property shape on a node shape targeting `term`'s own
 * rdf:type (see ownClassNodeShapes) that's annotated shui:propertyRole st:ColorRole - i.e. what to
 * walk from `term` itself (not from some enclosing property's value) to find a swatch color for
 * it. Not part of the spec; a ShapeThing-original role like st:GeoRole, but
 * resolved off the value's own class rather than propertyShape's valueNodeShapes - see
 * valueNodeColor.
 */
export function colorRolePropertyPaths(
  term: Term,
  dataGraph: RdfStore,
  shapesGraph: RdfStore,
): PropertyPath[] {
  return propertyPathsByRoleForNodeShapes(
    ownClassNodeShapes(term, dataGraph, shapesGraph),
    shapesGraph,
    st("ColorRole"),
  );
}

// 8.2.3 Value Node Labels
export function valueNodeLabel(options: ValueNodeLabelOptions): Literal {
  return resolveValueNodeLabel(options, new Set());
}

// `visiting` holds the terms whose labels are currently being resolved further up this call
// stack. A LabelRole path that lands on a resource recurses (step 2), so cyclic data along that
// path (A -> B -> A, none with a literal label) would otherwise recurse forever. A term reached a
// second time skips step 2 and falls through to steps 3-6 instead.
function resolveValueNodeLabel(
  { term, propertyShape, languages, labelRoleNodeShapes }: ValueNodeLabelOptions,
  visiting: Set<string>,
): Literal {
  const { shapesGraph, dataGraph } = propertyShape;

  // 1. If V is a literal, use its lexical form as the label.
  if (term.termType === "Literal") {
    return term;
  }

  const effLanguages = effectiveLanguages(propertyShape, languages ?? []);

  // 2. shui:LabelRole-annotated path(s) from V, walked in the data graph. An sh:alternativePath's
  // branches normally follow real SHACL "OR" semantics: the first branch with a value wins. A
  // property shape opted into st:mergeAlternatives instead resolves every branch independently and
  // combines them into one composed label (e.g. a quantity/unit/name triple describing one
  // ingredient becomes "1.0 Kilogram Beef fillet") - see composeAlternatives. A branch that
  // resolves to a resource rather than a literal (e.g. schema:unitCode, an IRI) recurses through
  // this same function - e.g. resolving to the unit's own rdfs:label - instead of being silently
  // dropped by a literal-only filter.
  const key = termKey(term);
  let roleLabelParts: string[] = [];
  if (!visiting.has(key)) {
    visiting.add(key);
    try {
      // A classification value is labelled by its own shape (labelRoleNodeShapes), everything else
      // by propertyShape's value node shapes.
      const entries = labelRoleNodeShapes
        ? labelRolePathEntriesForNodeShapes(labelRoleNodeShapes, shapesGraph)
        : labelRolePathEntries(propertyShape);
      roleLabelParts = entries.flatMap(({ path, mergeAlternatives, mergeTemplates }) => {
        if (mergeAlternatives && path.type === "alternative") {
          const composed = composeAlternatives({
            branches: path.items,
            term,
            dataGraph,
            languages: effLanguages,
            locale: compositionLocale(languages, effLanguages),
            template: bestTemplate(mergeTemplates, effLanguages),
            labelOf: (resource) =>
              resolveValueNodeLabel(
                { term: resource, propertyShape, languages, labelRoleNodeShapes },
                visiting,
              ).value,
          });
          return composed ? [composed] : [];
        }
        return resolveLabelRolePathParts(
          path,
          term,
          propertyShape,
          effLanguages,
          languages,
          labelRoleNodeShapes,
          visiting,
        );
      });
    } finally {
      visiting.delete(key);
    }
  }
  if (roleLabelParts.length > 0) {
    return factory.literal(roleLabelParts.join(" "));
  }

  const labelPaths = effectiveLabelPredicates(shapesGraph, "term");

  // 3. DATA graph, subject V, configured label path(s) (default rdfs:label).
  for (const path of labelPaths) {
    const literal = language(
      walkPropertyPath(path, term, dataGraph).filter((v): v is Literal => v.termType === "Literal"),
      effLanguages,
    );
    if (literal) return literal;
  }

  // 4. SHAPES graph, subject V, configured label path(s).
  for (const path of labelPaths) {
    const literal = language(
      walkPropertyPath(path, term, shapesGraph).filter(
        (v): v is Literal => v.termType === "Literal",
      ),
      effLanguages,
    );
    if (literal) return literal;
  }

  // 5. If V is an IRI, use local-name resolution of V, humanized by splitting into words at
  // camelCase/acronym and letter-digit boundaries.
  // 6. If V is a blank node, use an implementation-specific placeholder.
  if (term.termType === "BlankNode") return factory.literal(term.value);
  return factory.literal(localNameLabel(term) ?? term.value);
}

/**
 * One shui:LabelRole path's own contribution to valueNodeLabel's combined text, for a path not
 * opted into st:mergeAlternatives (that one is composed by composeAlternatives instead). An
 * sh:alternativePath follows real SHACL alternation: the first branch with a value wins (early
 * exit), matching the federated SPARQL role lookup's own sample()-based pick-one behavior (see
 * outputs/render/hooks/query.ts's buildRoleLookupQuery). Any other path type walks straight to its
 * value(s): a literal picks the best-language match among them, a resource recurses through
 * valueNodeLabel itself (e.g. schema:unitCode's own rdfs:label) rather than being dropped.
 */
function resolveLabelRolePathParts(
  path: PropertyPath,
  term: Term,
  propertyShape: PropertyUIElement,
  effLanguages: LanguageRange[],
  languages: BCP47[] | undefined,
  labelRoleNodeShapes: Quad_Subject[] | undefined,
  visiting: Set<string>,
): string[] {
  if (path.type === "alternative") {
    for (const item of path.items) {
      const parts = resolveLabelRolePathParts(
        item,
        term,
        propertyShape,
        effLanguages,
        languages,
        labelRoleNodeShapes,
        visiting,
      );
      if (parts.length > 0) return parts;
    }
    return [];
  }

  const values = walkPropertyPath(path, term, propertyShape.dataGraph);
  const literal = language(
    values.filter((v): v is Literal => v.termType === "Literal"),
    effLanguages,
  );
  if (literal) return [literal.value];

  const resource = values.find((v) => v.termType !== "Literal");
  return resource
    ? [
        resolveValueNodeLabel(
          { term: resource, propertyShape, languages, labelRoleNodeShapes },
          visiting,
        ).value,
      ]
    : [];
}

/** Whether a property shape is opted into st:mergeAlternatives. */
function hasMergeAlternatives(property: Term, shapesGraph: RdfStore): boolean {
  return shapesGraph
    .getQuads(property as Quad_Subject, st("mergeAlternatives"))
    .some((quad) => quad.object.value === "true");
}

/** A property shape's st:mergeTemplate, in every language it is given in. */
function mergeTemplates(property: Term, shapesGraph: RdfStore): Term[] {
  return shapesGraph
    .getQuads(property as Quad_Subject, st("mergeTemplate"))
    .map((quad) => quad.object)
    .filter((object) => object.termType === "Literal");
}

function bestTemplate(templates: Term[], languages: LanguageRange[]): string | undefined {
  return templates.length > 0 ? language(templates, languages).value : undefined;
}

/**
 * The locale a composed text joins a branch's several values in: the caller's own language, else
 * the first concrete language among the effective ones - see composeAlternatives.
 */
function compositionLocale(
  languages: BCP47[] | undefined,
  effLanguages: LanguageRange[],
): string | undefined {
  return [...(languages ?? []), ...effLanguages].find((range) => range !== "" && range !== "*");
}

/**
 * st:mergeAlternatives on the property itself, rather than on a shui:LabelRole of its values: the
 * one text composed from every branch of the property's sh:alternativePath, walked from its focus
 * node (see composeAlternatives). Undefined when the property isn't opted in, its sh:path isn't an
 * sh:alternativePath, or nothing composes. View mode shows it in place of the property's values.
 */
export function composedValue({
  propertyShape,
  languages,
  locale,
}: {
  propertyShape: PropertyUIElement;
  languages?: BCP47[];
  // The locale to join a branch's values in, when not the first of `languages`.
  locale?: string;
}): Literal | undefined {
  const path = propertyShape.propertyPath();
  if (path?.type !== "alternative") return undefined;
  const { shapesGraph, dataGraph, focusNode } = propertyShape;
  const shapes = propertyShape.propertyShapes;
  if (!shapes.some((shape) => hasMergeAlternatives(shape, shapesGraph))) return undefined;

  const effLanguages = effectiveLanguages(propertyShape, languages ?? []);
  const composed = composeAlternatives({
    branches: path.items,
    term: focusNode,
    dataGraph,
    languages: effLanguages,
    locale: locale ?? compositionLocale(languages, effLanguages),
    template: bestTemplate(
      shapes.flatMap((shape) => mergeTemplates(shape, shapesGraph)),
      effLanguages,
    ),
    labelOf: (resource) => valueNodeLabel({ term: resource, propertyShape, languages }).value,
  });
  return composed ? factory.literal(composed) : undefined;
}

type ValueNodeClassificationOptions = {
  term: Term;
  propertyShape: PropertyUIElement;
  languages?: BCP47[];
};

/**
 * Secondary, disambiguating info for V: every value of a shui:ClassificationRole-annotated path
 * from V in the data graph (e.g. a pseudonym alongside a person's name, or each of a linked
 * concept's own schemes). The path's end can be either a literal directly (e.g. skos:definition)
 * or a resource (e.g. skos:inScheme, landing on a skos:ConceptScheme) - every distinct resource is
 * kept, as `term` as-is (so e.g. a chip can still link out to it), with `label` resolved via
 * valueNodeLabel *again*, this time rooted at that resource rather than V, and against the node
 * shape(s) describing that resource (the classification property shape's own sh:node, or a shape
 * targeting its sh:class) rather than propertyShape's - so a concept scheme shows its own label
 * (dct:title), not the concept shape's skos:prefLabel. Literals are language alternatives of one
 * another rather than separate classifications, so only the best-language match among them is kept.
 * Not part of the spec; a project-specific extension mirroring valueNodeLabel's step 2 only for the
 * initial ClassificationRole hop.
 */
export function valueNodeClassifications({
  term,
  propertyShape,
  languages,
}: ValueNodeClassificationOptions): { term: Term; label: string }[] {
  if (term.termType === "Literal") return [];

  const { dataGraph } = propertyShape;
  const effLanguages = effectiveLanguages(propertyShape, languages ?? []);
  const literals: Term[] = [];
  const resources: { term: Term; labelRoleNodeShapes: Quad_Subject[] }[] = [];
  for (const { path, valueNodeShapes: shapes } of classificationRolePropertyShapes(propertyShape)) {
    for (const value of walkPropertyPath(path, term, dataGraph)) {
      if (value.termType === "Literal") literals.push(value);
      else if (!resources.some(({ term: seen }) => seen.equals(value))) {
        resources.push({ term: value, labelRoleNodeShapes: shapes });
      }
    }
  }

  const bestLiteral = literals.length > 0 ? language(literals, effLanguages) : undefined;

  return [
    ...(bestLiteral ? [{ term: bestLiteral, label: bestLiteral.value }] : []),
    ...resources.map(({ term: resource, labelRoleNodeShapes }) => ({
      term: resource,
      label: valueNodeLabel({
        term: resource,
        propertyShape,
        languages,
        // Fall back to propertyShape's value shapes when the classification property declares none.
        ...(labelRoleNodeShapes.length > 0 && { labelRoleNodeShapes }),
      }).value,
    })),
  ];
}

type ValueNodeDepictionOptions = {
  term: Term;
  propertyShape: PropertyUIElement;
};

/**
 * An image representing V: the first value of a shui:DepictionRole-annotated path from V in the
 * data graph, e.g. foaf:depiction. Undefined when V is a literal (nothing to walk from) or no such
 * value exists.
 */
export function valueNodeDepiction({
  term,
  propertyShape,
}: ValueNodeDepictionOptions): NamedNode | undefined {
  if (term.termType === "Literal") return undefined;

  const { dataGraph } = propertyShape;

  return depictionRolePropertyPaths(propertyShape)
    .flatMap((path) => walkPropertyPath(path, term, dataGraph))
    .find((value): value is NamedNode => value.termType === "NamedNode");
}

/**
 * The property paths (sh:path) of every property shape on `propertyShape`'s sh:node (or on any
 * node shape targeting its sh:class via sh:targetClass) that's annotated shui:propertyRole
 * shui:IconRole - what to walk from a value node to find its own icon, e.g. to build a SPARQL query
 * (see query.ts). Mirrors depictionRolePropertyPaths; a shape-level sh:defaultValue icon is
 * resolved separately, see valueNodeIcon.
 */
export function iconRolePropertyPaths(propertyShape: PropertyUIElement): PropertyPath[] {
  return propertyPathsByRole(propertyShape, shui("IconRole"));
}

/**
 * Every property shape on `propertyShape`'s valueNodeShapes annotated shui:propertyRole
 * shui:IconRole - the property shapes themselves rather than just their paths (unlike
 * propertyPathsByRole), since valueNodeIcon also needs each one's own sh:defaultValue.
 */
function iconRolePropertyShapes(propertyShape: PropertyUIElement): Quad_Subject[] {
  const { shapesGraph } = propertyShape;
  return memoByShapes(propertyShape, "iconRolePropertyShapes", () =>
    valueNodeShapes(propertyShape).flatMap((node) =>
      shapesGraph
        .getQuads(node, sh("property"))
        .map(({ object }) => object as Quad_Subject)
        .filter(
          (property) =>
            shapesGraph.getQuads(property, shui("propertyRole"), shui("IconRole")).length > 0,
        ),
    ),
  );
}

// An IconRole value is an image IRI, either as a plain IRI (sh:nodeKind sh:IRI) or as an
// xsd:anyURI literal - both normalized to a NamedNode so callers render them the same way. Also used
// by query.ts for an IconRole value bound by a (possibly federated) SPARQL lookup.
export function asIconIri(value: Term): NamedNode | undefined {
  if (value.termType === "NamedNode") return value;
  if (value.termType === "Literal" && value.datatype.equals(xsd("anyURI"))) {
    return factory.namedNode(value.value);
  }
  return undefined;
}

type ValueNodeIconOptions = {
  term: Term;
  propertyShape: PropertyUIElement;
};

/**
 * A small icon shown next to V's label: the first value of a shui:IconRole-annotated path from V in
 * the data graph (e.g. schema:logo), falling back to that property shape's own sh:defaultValue -
 * icons are typically shared by every instance of a class, so a shape-level default is the common
 * case rather than a per-resource triple. Unlike valueNodeDepiction, the default also applies to a
 * value with no local triples at all (e.g. a federated IRI), since it never needs the data graph.
 */
export function valueNodeIcon({
  term,
  propertyShape,
}: ValueNodeIconOptions): NamedNode | undefined {
  if (term.termType === "Literal") return undefined;

  const { dataGraph, shapesGraph } = propertyShape;
  const properties = iconRolePropertyShapes(propertyShape);

  const ownValue = iconRolePropertyPaths(propertyShape)
    .flatMap((path) => walkPropertyPath(path, term, dataGraph))
    .map(asIconIri)
    .find((icon) => icon !== undefined);
  if (ownValue) return ownValue;

  return properties
    .flatMap((property) => shapesGraph.getQuads(property, sh("defaultValue")))
    .map(({ object }) => asIconIri(object))
    .find((icon) => icon !== undefined);
}

type ValueNodeDescriptionOptions = {
  term: Term;
  propertyShape: PropertyUIElement;
  languages?: BCP47[];
};

/**
 * A longer, free-text summary of V (e.g. a chef's own biography): the best-language match from a
 * shui:DescriptionRole-annotated path from V in the data graph. Undefined when V is a literal
 * (nothing to walk from) or no such value exists - mirrors valueNodeDepiction, but resolving to a
 * language-selected string rather than an image IRI, the same way propertyDescription resolves a
 * property's own help text.
 */
export function valueNodeDescription({
  term,
  propertyShape,
  languages,
}: ValueNodeDescriptionOptions): string | undefined {
  if (term.termType === "Literal") return undefined;

  const { dataGraph } = propertyShape;
  const effLanguages = effectiveLanguages(propertyShape, languages ?? []);

  const values = descriptionRolePropertyPaths(propertyShape).flatMap((path) =>
    walkPropertyPath(path, term, dataGraph),
  );
  const best = language(
    values.filter((v): v is Literal => v.termType === "Literal"),
    effLanguages,
  );
  return best && descriptionText(best);
}

type ValueNodeColorOptions = {
  term: Term;
  propertyShape: PropertyUIElement;
};

/**
 * A swatch color for V (e.g. to color a ClassificationRole chip, or a CategoryFacet option): the
 * first literal value of a st:ColorRole-annotated path declared on a node shape targeting one of
 * V's own rdf:type values (see ownClassNodeShapes/colorRolePropertyPaths) - unlike
 * valueNodeDepiction/valueNodeDescription (resolved via propertyShape's own valueNodeShapes), this
 * is resolved off what V is actually asserted to BE, not what the enclosing property declares its
 * values look like. A literal value is returned as-is (a plain CSS color string, e.g. "#ff0000" or
 * "red"); a blank node in st:ColorEditor/st:ColorViewer's own HSL convention (st:hue/
 * st:saturation/st:lightness, see helpers/colorBuckets.ts's Hsl) is converted to hex, same as
 * ColorViewer does for display - no language selection, since color isn't language-dependent.
 * Undefined when V is a literal (no rdf:type of its own) or no such value exists.
 */
export function valueNodeColor({ term, propertyShape }: ValueNodeColorOptions): string | undefined {
  return resourceColor(term, propertyShape.dataGraph, propertyShape.shapesGraph);
}

/**
 * valueNodeColor for a resource on its own, without a property shape - its st:ColorRole is read
 * from the node shapes of its own rdf:type either way. E.g. the color of a calendar event's
 * classification (see calendar/events.ts).
 */
export function resourceColor(
  term: Term,
  dataGraph: RdfStore,
  shapesGraph: RdfStore,
): string | undefined {
  if (term.termType === "Literal") return undefined;

  return firstColor(
    colorRolePropertyPaths(term, dataGraph, shapesGraph).flatMap((path) =>
      walkPropertyPath(path, term, dataGraph),
    ),
    dataGraph,
  );
}

/** The first of `values`, those of an st:ColorRole property, that is a color: CSS text or an HSL node. */
export function firstColor(values: Term[], dataGraph: RdfStore): string | undefined {
  for (const value of values) {
    if (value.termType === "Literal") return value.value;
    const hex = hslNodeToHex(value, dataGraph);
    if (hex) return hex;
  }
  return undefined;
}

// An st:ColorEditor-style HSL blank node's hex, or undefined when it doesn't carry all three
// st:hue/st:saturation/st:lightness triples (yet) - same partial-node handling as ColorViewer.
function hslNodeToHex(node: Term, dataGraph: RdfStore): string | undefined {
  if (node.termType !== "BlankNode" && node.termType !== "NamedNode") return undefined;
  const read = (predicate: NamedNode) =>
    dataGraph.getQuads(node as Quad_Subject, predicate)[0]?.object.value;
  const h = read(st("hue"));
  const s = read(st("saturation"));
  const l = read(st("lightness"));
  if (h === undefined || s === undefined || l === undefined) return undefined;
  return hslToHex({ h: parseFloat(h), s: parseFloat(s), l: parseFloat(l) });
}

type NodeShapeLabelOptions = {
  nodeShapes: Quad_Subject[];
  shapesGraph: RdfStore;
  languages?: BCP47[];
};

/**
 * What the node shape(s) describe, as a title-ready label (e.g. "Person" in "Create Person"): the
 * first shape - in nodeShapes' own order - with a label of its own (see groupLabel: rdfs:label,
 * then sh:name), else its sh:targetClass's rdfs:label in the shapes graph, else the humanized
 * local name of the first shape's target class (or the shape itself, an implicit class shape).
 * Shape metadata, so `languages` is the interface language, not the content language.
 */
export function nodeShapeLabel({
  nodeShapes,
  shapesGraph,
  languages,
}: NodeShapeLabelOptions): string | undefined {
  const effLanguages = configuredLanguages(shapesGraph, languages ?? []);
  const targetClassOf = (node: Quad_Subject) =>
    shapesGraph.getQuads(node, sh("targetClass"))[0]?.object;

  for (const node of nodeShapes) {
    const label = groupLabel({ node, shapesGraph, languages });
    if (label) return label;

    const targetClass = targetClassOf(node);
    if (!targetClass) continue;
    const classLabel = language(
      shapesGraph
        .getQuads(targetClass, rdfs("label"))
        .map((quad) => quad.object)
        .filter((value): value is Literal => value.termType === "Literal"),
      effLanguages,
    );
    if (classLabel) return classLabel.value;
  }

  const first = nodeShapes[0];
  if (!first) return undefined;
  const fallback = targetClassOf(first) ?? first;
  return fallback.termType === "NamedNode" ? (localNameLabel(fallback) ?? undefined) : undefined;
}

type FocusNodeLabelOptions = {
  term: Term;
  nodeShapes: Quad_Subject[];
  shapesGraph: RdfStore;
  dataGraph: RdfStore;
  languages?: BCP47[];
};

/**
 * The root focus node's own label (e.g. "Alice" in "Edit Alice") - valueNodeLabel's steps 2-3 for
 * a node that isn't the value of any property shape: a shui:LabelRole path on one of nodeShapes,
 * then the configured label predicate(s) (default rdfs:label), both walked in the data graph.
 * Undefined, rather than a local-name fallback, when neither finds a literal - a minted IRI like
 * urn:uuid:... makes a poor title, so the caller falls back to the shape's label instead.
 */
export function focusNodeLabel({
  term,
  nodeShapes,
  shapesGraph,
  dataGraph,
  languages,
}: FocusNodeLabelOptions): string | undefined {
  const effLanguages = configuredLanguages(shapesGraph, languages ?? []);
  const paths = [
    ...propertyPathsByRoleForNodeShapes(nodeShapes, shapesGraph, shui("LabelRole")),
    ...effectiveLabelPredicates(shapesGraph, "term"),
  ];

  for (const path of paths) {
    const literal = language(
      walkPropertyPath(path, term, dataGraph).filter((v): v is Literal => v.termType === "Literal"),
      effLanguages,
    );
    if (literal) return literal.value;
  }
  return undefined;
}

type TermLabelOptions = {
  term: Term;
  shapesGraph: RdfStore;
  dataGraph?: RdfStore;
  languages?: BCP47[];
};

const isPropertyShape = (term: Term, shapesGraph: RdfStore) =>
  shapesGraph.getQuads(term, sh("path")).length > 0;

const isNodeShape = (term: Term, shapesGraph: RdfStore) =>
  shapesGraph.getQuads(term, rdf("type"), sh("NodeShape")).length > 0 ||
  shapesGraph.getQuads(term, sh("targetClass")).length > 0 ||
  shapesGraph.getQuads(term, sh("property")).length > 0;

/**
 * A label for any term in a shapes graph, with no PropertyUIElement around it - for tools that
 * list shapes graph contents (a shapes editor's trees, breadcrumbs, links). Dispatches to the
 * resolution matching what the term is: propertyShapeLabel for a property shape, nodeShapeLabel
 * for a node shape, else groupLabel (rdfs:label, then sh:name - property groups, classes, rules),
 * then graphTermLabel's data-graph lookup, then the humanized local name. Undefined for a blank
 * node with no label at all.
 */
export function termLabel({
  term,
  shapesGraph,
  dataGraph,
  languages,
}: TermLabelOptions): string | undefined {
  if (isPropertyShape(term, shapesGraph))
    return propertyShapeLabel({ propertyShape: term, shapesGraph, dataGraph, languages });
  if (isNodeShape(term, shapesGraph) && term.termType !== "Literal")
    return nodeShapeLabel({ nodeShapes: [term as Quad_Subject], shapesGraph, languages });
  return (
    groupLabel({ node: term, shapesGraph, languages }) ??
    graphTermLabel({ term, shapesGraph, dataGraph, languages }) ??
    localNameLabel(term) ??
    undefined
  );
}
