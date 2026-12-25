import type { Literal, NamedNode, Quad, Quad_Object, Quad_Subject, Term } from "@rdfjs/types";
import { memoByShapes } from "@/structure/shapeMemo.ts";
import { RdfStore } from "rdf-stores";
import { bestByLanguage } from "@/helpers/bestByLanguage.ts";
import { factory } from "@/helpers/factory.ts";
import { hashString } from "@/helpers/hashString.ts";
import { sh, shui, st } from "@/helpers/namespaces.ts";
import type { BCP47, LanguageRange } from "@/types/BCP47.ts";
import { parsePropertyPath, type PropertyPath } from "@/structure/paths/parsePropertyPath.ts";
import { listHeadPath } from "@/structure/paths/listPath.ts";
import { walkPropertyPath } from "@/structure/paths/walkPropertyPath.ts";
import { insertPropertyPath } from "@/structure/paths/insertPropertyPath.ts";
import { replacePropertyPath } from "@/structure/paths/replacePropertyPath.ts";
import { removePropertyPath } from "@/structure/paths/removePropertyPath.ts";
import {
  branchHoldingValue,
  defaultWriteBranch,
  switchableAlternativeBranches,
} from "@/structure/paths/alternativePathBranches.ts";
import { moveReifiers } from "@/structure/reifiers.ts";
import { transact } from "@/helpers/reactiveRdfStore.ts";
import { score, select, type WidgetScoreResult } from "@/scoring/score.ts";
import { createDefaultTerm } from "@/widgets/defaultTerm.ts";
import type { Widgets } from "@/widgets/types.ts";
import type { WidgetReporter } from "@/scoring/report.ts";
import { scoringGraphFor } from "@/scoring/split.ts";
import { getWidgetComponent, widgetModeForPredicate, type WidgetMode } from "@/widgets/lookup.ts";
import { toSparql, type ToSparqlOptions } from "@/structure/paths/toSparql.ts";
import { resolutions } from "@/structure/constraintResolutions.ts";
import { dedupeTerms } from "@/helpers/dedupeTerms.ts";
import { composedValue, propertyDescription, propertyLabel } from "@/resolution/label.ts";
import { EMPTY_SCORES_GRAPH } from "@/structure/memo.ts";
import { orderedValues } from "@/structure/orderedValues.ts";
import type { NodeExpression } from "@/nodeExpressions/ast.ts";
import { valuesExpressionOf } from "@/nodeExpressions/parse.ts";

export type PropertyUIElementOptions = {
  shapesGraph: RdfStore;
  dataGraph: RdfStore;
  scoresGraph?: RdfStore;
  // Required - see NodeUIElementOptions.widgetRegistry.
  widgetRegistry: Widgets;
  focusNode: Quad_Subject;
  propertyShapes: NamedNode[];
  // The chain of SPARQL-rendered paths (toSparql) walked from the Environment's own root
  // focusNode down to this element's own focusNode - see NodeUIElementOptions.ancestorPath and
  // dataId() below.
  ancestorPath?: string[];
};

type ShBase = "http://www.w3.org/ns/shacl#";
type ShIri<T extends string> = `${ShBase}${T}`;

type NumberPredicates = ShIri<
  | "minCount"
  | "maxCount"
  | "minLength"
  | "maxLength"
  | "qualifiedMinCount"
  | "qualifiedMaxCount"
  | "minListLength"
  | "maxListLength"
  | "order"
  | "minExclusive"
  | "minInclusive"
  | "maxExclusive"
  | "maxInclusive"
>;
type BooleanPredicates = ShIri<
  "closed" | "singleLine" | "uniqueLang" | "uniqueMembers" | "reificationRequired"
>;
type SingleTermPredicates = ShIri<"name" | "codeIdentifier" | "group" | "severity" | "datatype">;

export type PredicateReturn<Iri extends string> = Iri extends NumberPredicates
  ? number | undefined
  : Iri extends BooleanPredicates
    ? boolean | undefined
    : Iri extends ShIri<"pattern">
      ? RegExp | undefined
      : Iri extends SingleTermPredicates
        ? Term | undefined
        : Term[];

export class PropertyUIElement {
  // A tag, not just a class to `instanceof`-check against: Vite HMR can reload this module (or one
  // it depends on) while an already-constructed instance is still sitting in memoized React state,
  // leaving that instance's prototype pointing at the *old* PropertyUIElement class. `instanceof`
  // against the newly re-imported class then returns false, so callers discriminating the
  // PropertyUIElement | ChoiceElement union must switch on `kind`, not `instanceof`.
  public readonly kind = "property" as const;
  public shapesGraph: RdfStore;
  public dataGraph: RdfStore;
  public scoresGraph: RdfStore;
  public widgetRegistry: Widgets;
  public focusNode: Quad_Subject;
  public propertyShapes: NamedNode[];
  public ancestorPath: string[];
  // Both derived from shapesGraph alone (read-only for an Environment's lifetime), so computed on
  // first use and kept for the instance's lifetime - see propertyPath() and widgetShapeSource().
  #path: PropertyPath | null | undefined;
  #authoredPath: PropertyPath | null | undefined;
  #valuesExpression: NodeExpression | null | undefined;
  #widgetShapeSource: { shapeNode: Term; shapesGraph: RdfStore } | undefined;

  constructor(options: PropertyUIElementOptions) {
    this.shapesGraph = options.shapesGraph;
    this.dataGraph = options.dataGraph;
    this.scoresGraph = options.scoresGraph ?? EMPTY_SCORES_GRAPH;
    this.widgetRegistry = options.widgetRegistry;
    this.focusNode = options.focusNode;
    this.propertyShapes = options.propertyShapes;
    this.ancestorPath = options.ancestorPath ?? [];
  }

  /**
   * Returns the value(s) declared for `predicate` across every property shape
   * grouped into this element. SHACL treats repeated constraint values
   * conjunctively (whether they come from one shape or several sharing this
   * element's path), so when more than one value is found it is resolved
   * per predicate (e.g. sh:minCount keeps the highest, sh:class keeps the
   * most specific, sh:in/sh:languageIn lists intersect). Predicates without a
   * registered resolution, and the common case of a single value, are simply
   * deduplicated and returned as-is.
   *
   * When `languages` is passed, the per-predicate resolution is bypassed
   * entirely in favor of picking the single best BCP47 match among the raw,
   * sh:order-ordered values (e.g. sh:name "Given name"@en, "Gegeven naam"@nl) -
   * falling back to a language-less value and then to whatever is there when
   * nothing matches. An empty `languages` array just returns the first raw
   * declared value by sh:order.
   */
  get<Iri extends string>(predicate: NamedNode<Iri>): PredicateReturn<Iri>;
  get(predicate: NamedNode, languages: LanguageRange[] | undefined): Term | undefined;
  get(predicate: NamedNode, languages?: LanguageRange[]): unknown {
    if (languages !== undefined) {
      const values = orderedValues(this, predicate);
      return languages.length ? bestByLanguage(values, languages) : values[0];
    }
    // Every resolution reads the shapes graph alone (see constraintResolutions.ts), so the result
    // is shared by every focus node rendering these same property shapes.
    return memoByShapes(this, `get ${predicate.value}`, () => {
      const values = orderedValues(this, predicate);
      const resolve = resolutions.get(predicate.value);
      return resolve ? resolve(values, this, predicate) : dedupeTerms(values);
    });
  }

  /**
   * This element's parsed sh:path - parsed once, on first use, rather than by every method below.
   * Every grouped shape shares the same path (propertiesForShape groups them by it), so
   * propertyShapes[0] alone determines it. `undefined` for a shape with no (parseable) sh:path,
   * e.g. a sh:memberShape placeholder (see MemberShapeList).
   *
   * For a SHACL 1.0 list path that renders as a sh:memberShape list (see listPathMemberShapes.ts)
   * this is the path to the list, as it is for sh:memberShape: getObjects() and the methods writing
   * a value all work on the list's head. authoredPath() is the path as the shape states it.
   */
  propertyPath(): PropertyPath | undefined {
    if (this.#path === undefined) {
      const path = this.authoredPath();
      this.#path = (path && this.isListPath() ? listHeadPath(path) : path) ?? null;
    }
    return this.#path ?? undefined;
  }

  /** The path exactly as sh:path states it - this property's identity, and what validation walks. */
  authoredPath(): PropertyPath | undefined {
    if (this.#authoredPath === undefined) {
      this.#authoredPath = parsePropertyPath(this.propertyShapes[0], this.shapesGraph) ?? null;
    }
    return this.#authoredPath ?? undefined;
  }

  /** Whether this is a SHACL 1.0 list path rendered as a sh:memberShape list. */
  isListPath(): boolean {
    return this.shapesGraph.getQuads(this.propertyShapes[0], st("memberShape")).length > 0;
  }

  /**
   * The value nodes SHACL validates: getObjects(), except for a SHACL 1.0 list path, where they are
   * the members of the list instead of its head.
   */
  valueNodes(): Term[] {
    const path = this.authoredPath();
    return path ? walkPropertyPath(path, this.focusNode, this.dataGraph) : [];
  }

  /**
   * This property's sh:values node expression (SHACL 1.2 node expressions), parsed once: its
   * values are derived from the data rather than stated in it, and never written. `undefined`
   * without one, or when it doesn't parse (warned about once).
   */
  valuesExpression(): NodeExpression | undefined {
    if (this.#valuesExpression === undefined) {
      this.#valuesExpression = valuesExpressionOf(this.propertyShapes, this.shapesGraph) ?? null;
    }
    return this.#valuesExpression ?? undefined;
  }

  /**
   * The actual value(s) this property currently holds on `this.focusNode`, found by walking this
   * element's path through `dataGraph` - as opposed to `get()`, which reads shape metadata like
   * sh:minCount from `shapesGraph`. Every grouped shape shares the same path (propertiesForShape
   * groups them by it), so propertyShapes[0] alone is enough to determine it.
   */
  getObjects(): Term[] {
    const path = this.propertyPath();
    if (!path) return [];
    return walkPropertyPath(path, this.focusNode, this.dataGraph);
  }

  /**
   * The values view mode shows: getObjects(), except for a property of at most one value
   * (sh:maxCount 1) with an sh:alternativePath, which shows the values of its first branch that
   * has any - the alternatives are tried in order, as for a label (resolution/label.ts). A thing
   * with both a photo and a logo, under [ sh:alternativePath ( schema:image schema:logo ) ], shows
   * its photo only.
   */
  viewObjects(): Term[] {
    const path = this.propertyPath();
    if (path?.type !== "alternative" || this.get(sh("maxCount")) !== 1) return this.getObjects();
    for (const branch of path.items) {
      const values = walkPropertyPath(branch, this.focusNode, this.dataGraph);
      if (values.length) return values;
    }
    return [];
  }

  /**
   * st:mergeAlternatives on this property itself: the one literal composed from every branch of
   * its sh:alternativePath (see composedValue in resolution/label.ts), which view mode shows in
   * place of getObjects(). Undefined when this property isn't opted in or nothing composes. Edit
   * mode, validation and writes keep using getObjects() - the alternation is still the data there.
   */
  composedObject(languages?: BCP47[], locale?: string): Literal | undefined {
    return composedValue({ propertyShape: this, languages, locale });
  }

  /** Whether view mode shows composedObject() in place of this property's values. */
  mergesAlternatives(): boolean {
    return (
      this.propertyPath()?.type === "alternative" &&
      this.propertyShapes.some((shape) =>
        this.shapesGraph
          .getQuads(shape as Quad_Subject, st("mergeAlternatives"))
          .some((quad) => quad.object.value === "true"),
      )
    );
  }

  /**
   * st:logicalBranchSwitching on this field's own shapes (a property shape, or an sh:memberShape for
   * a list's items): whether its sh:or/sh:xone branch switcher shows, overriding the environment's
   * enableLogicalBranchSwitching (`fallback`) for this one field.
   */
  logicalBranchSwitching(fallback: boolean): boolean {
    for (const shape of this.propertyShapes) {
      const [quad] = this.shapesGraph.getQuads(shape as Quad_Subject, st("logicalBranchSwitching"));
      if (quad) return quad.object.value === "true";
    }
    return fallback;
  }

  /**
   * Writes `value` into `this.dataGraph` as an additional value of this property on
   * `this.focusNode` - the write-side counterpart to getObjects(), walking (and creating any
   * missing intermediate nodes along) this element's path rather than reading through it.
   */
  addObject(value: Term): void {
    const path = this.propertyPath();
    if (!path) return;
    transact(this.dataGraph, () =>
      insertPropertyPath(
        resolveAlternativeWritePath(this, path),
        this.focusNode,
        this.dataGraph,
        value,
      ),
    );
  }

  /**
   * Swaps `oldValue` for `newValue` in `this.dataGraph`, in place - unlike addObject(), which
   * always appends a sibling value, this edits the one value it's given rather than the whole set,
   * so it does nothing if `oldValue` isn't currently reachable through this element's path.
   */
  replaceObject(oldValue: Term, newValue: Term): void {
    const path = this.propertyPath();
    if (!path) return;
    transact(this.dataGraph, () => {
      const existing = walkPropertyPath(path, this.focusNode, this.dataGraph).some((term) =>
        term.equals(oldValue),
      );

      if (!existing) {
        insertPropertyPath(
          resolveAlternativeWritePath(this, path),
          this.focusNode,
          this.dataGraph,
          newValue,
        );
      } else {
        replacePropertyPath(
          resolveAlternativeWritePath(this, path, oldValue),
          this.focusNode,
          this.dataGraph,
          oldValue,
          newValue,
        );
      }
    });
  }

  /**
   * Removes `value` from `this.dataGraph` for this property on `this.focusNode` - the delete-side
   * counterpart to addObject(), dropping the one value it's given rather than the whole set, so it
   * does nothing if `value` isn't currently reachable through this element's path.
   */
  removeObject(value: Term): void {
    const path = this.propertyPath();
    if (!path) return;
    transact(this.dataGraph, () =>
      removePropertyPath(
        resolveAlternativeWritePath(this, path, value),
        this.focusNode,
        this.dataGraph,
        value,
      ),
    );
  }

  /**
   * The branch predicates of this element's own path, when it's a top-level sh:alternativePath
   * every one of whose branches is a plain predicate (e.g. `sh:alternativePath (dc:title
   * rdfs:label)`) - see structure/paths/alternativePathBranches.ts's switchableAlternativeBranches.
   * `undefined` both when this isn't an alternative path at all and when it's a "complex" one (a
   * branch that's itself a sequence/inverse/nested alternative) - the UI layer's
   * AlternativePathSwitcher uses this to decide whether there's anything to switch between.
   */
  alternativePathBranches(): NamedNode[] | undefined {
    const path = this.propertyPath();
    return path ? switchableAlternativeBranches(path) : undefined;
  }

  /**
   * Which of alternativePathBranches() currently holds `value` on this.focusNode - undefined both
   * when this element's path isn't a switchable alternative, and when `value` isn't currently
   * reachable through any branch (e.g. a not-yet-committed placeholder value). Purely derived from
   * dataGraph on every call, no separate "which branch was picked" state to keep in sync.
   */
  activeAlternativePathBranch(value: Term): NamedNode | undefined {
    const branches = this.alternativePathBranches();
    if (!branches) return undefined;
    return branchHoldingValue(branches, this.focusNode, this.dataGraph, value);
  }

  /**
   * Which branch a brand new value for this property would currently be written to - see
   * structure/paths/alternativePathBranches.ts's defaultWriteBranch. Used by
   * AlternativePathSwitcher to show a sensible pre-selection before anything has been pinned or
   * written yet.
   */
  defaultAlternativePathBranch(): NamedNode | undefined {
    const branches = this.alternativePathBranches();
    if (!branches) return undefined;
    return defaultWriteBranch(branches, this.focusNode, this.dataGraph);
  }

  /**
   * Moves `value` from whichever branch currently holds it to `branch` - the "move" counterpart to
   * replaceObject()'s "coerce" (see widgets/defaultTerm.ts's coerceTermToBranch, used for sh:or/
   * sh:xone instead): the term itself is untouched, only which predicate asserts it changes, so this
   * removes the exact (focusNode, currentBranch, value) triple and adds (focusNode, branch, value)
   * rather than reusing replacePropertyPath's same-predicate swap. No-ops when this element's path
   * isn't a switchable alternative, when `value` isn't currently reachable through any branch
   * (nothing to move), or when it's already under `branch`. Both writes are grouped into a single
   * transact() so Ctrl+Z undoes the whole move as one step.
   */
  setAlternativePathBranch(value: Term, branch: NamedNode): void {
    const branches = this.alternativePathBranches();
    if (!branches) return;

    const currentBranch = branchHoldingValue(branches, this.focusNode, this.dataGraph, value);
    if (!currentBranch || currentBranch.equals(branch)) return;

    transact(this.dataGraph, () => {
      moveReifiers(
        factory.quad(this.focusNode, currentBranch, value as Quad_Object),
        factory.quad(this.focusNode, branch, value as Quad_Object),
        this.dataGraph,
      );
      removePropertyPath(
        { type: "predicate", predicate: currentBranch },
        this.focusNode,
        this.dataGraph,
        value,
      );
      insertPropertyPath(
        { type: "predicate", predicate: branch },
        this.focusNode,
        this.dataGraph,
        value,
      );
    });
  }

  /**
   * True when `value` is also reachable by walking this element's own path through
   * `readOnlyGraph` - the same walk getObjects() does over dataGraph, just against a different
   * graph. Used by edit mode to render a value's viewer instead of its editor (see
   * outputs/render/modes/edit/WidgetSlot.tsx) - purely graph-membership-driven, e.g. for an
   * embedder that materializes inferred/derived triples into dataGraph and also hands them back
   * here to mark them non-editable. Takes readOnlyGraph as a parameter rather than storing it on
   * the instance, keeping this layer decoupled from Environment.
   */
  isReadOnly(value: Term, readOnlyGraph: RdfStore): boolean {
    const path = this.propertyPath();
    if (!path) return false;
    return walkPropertyPath(path, this.focusNode, readOnlyGraph).some((term) => term.equals(value));
  }

  /**
   * The node shapes a reifier of this property's statements must conform to (sh:reifierShape).
   * Only for a path that is an IRI, as SHACL requires with sh:reifierShape: a value found through
   * any other path has no one statement to reify.
   */
  reifierShapes(): Quad_Subject[] {
    if (this.propertyPath()?.type !== "predicate") return [];
    return this.get(sh("reifierShape")) as Quad_Subject[];
  }

  /** The statement that gives this property `value`, as a triple term - see reifierShapes(). */
  tripleOf(value: Term): Quad | undefined {
    const path = this.propertyPath();
    if (path?.type !== "predicate") return undefined;
    return factory.quad(this.focusNode, path.predicate, value as Quad_Object);
  }

  /**
   * `prefixed: true` renders predicates as `prefix:localName` (toSparql's own ToSparqlOptions)
   * for human-facing display - e.g. a title tooltip - where a known vocabulary prefix makes the
   * path far more readable than its full `<iri>` form. Leave it unset for any use tied to this
   * path's identity (dataId(), nestedAncestorPath(), elementKey.ts, groupPropertyShapesByPath's
   * equality check): those need the exact, unambiguous `<iri>` form to stay stable/comparable.
   */
  pathAsSparql(options?: ToSparqlOptions): string | undefined {
    const path = this.authoredPath();
    if (!path) return undefined;
    return toSparql(path, options);
  }

  /**
   * A stable, CSS-safe token identifying this exact property at this exact position in the form -
   * for an embedder to hook custom styling onto (see FormElement's own `data-id`). Hashes
   * ancestorPath + this property's own path rather than propertyShapes' own term identity: a
   * property shape is very often a blank node (the common `sh:property [ ... ]` pattern), whose
   * internal label is assigned arbitrarily by whichever parse produced it and isn't guaranteed
   * stable across reloads - the full path-from-root is entirely IRI/path-derived instead, so it
   * stays stable, and it disambiguates a path reused at different nesting depths (rdfs:label
   * being the classic case: the same path both at the top level and inside a nested DetailsEditor
   * form) where sparqlPath alone would collide.
   */
  dataId(): string | undefined {
    const sparqlPath = this.pathAsSparql();
    if (!sparqlPath) return undefined;
    return hashString([...this.ancestorPath, sparqlPath].join(">"));
  }

  /**
   * `ancestorPath` extended by this property's own path - the value a nested NodeUIElement built
   * "one hop past" this property (DetailsEditor's sh:node body, or a MemberShapeList item's own
   * nested form) should be given as its own `ancestorPath`. Falls back to this.ancestorPath
   * unchanged when this property has no sh:path of its own (a memberShape placeholder, see
   * MemberShapeList) - there's no segment to add for that hop.
   */
  nestedAncestorPath(): string[] {
    const sparqlPath = this.pathAsSparql();
    return sparqlPath ? [...this.ancestorPath, sparqlPath] : this.ancestorPath;
  }

  /**
   * The best available display label, per 8.2.2 Property Labels (with one deliberate divergence -
   * see propertyLabel()'s own step 1 comment): the property shape's own configured label value
   * (sh:name by default) if it has a value in the interface language being rendered, otherwise the
   * ontology property the path targets (rdfs:label by default), otherwise sh:name again in whatever
   * language it does have, and only then the term's own local name - so this never returns undefined.
   * For a path with no single terminal predicate (e.g. sh:alternativePath), the property shape node
   * itself stands in as the term to fall back from. `isPropertyPath: true` opts into propertyLabel()'s
   * step 1 (the property shape's own value) - only valid here, where `term` genuinely is this
   * element's own sh:path target; propertyLabel()'s other callers label unrelated terms (a widget
   * IRI, a class node) using this element purely as graph/language context, and must not have this
   * element's own sh:name leak into that.
   */
  label(languages?: BCP47[]): string {
    const path = this.propertyPath();
    const predicate = (path && terminalPredicate(path)) ?? this.propertyShapes[0];
    return propertyLabel({
      term: predicate,
      propertyShape: this,
      languages,
      isPropertyPath: true,
    });
  }

  /**
   * The property's description/help text - see propertyDescription() (resolution/label.ts) for the
   * resolution order (not a spec clause; mirrors label()'s own mechanism). Unlike label(), this can
   * return undefined - a property simply has no description when nothing matches, and every caller
   * already only renders it when truthy.
   */
  description(languages?: BCP47[]): string | undefined {
    const path = this.propertyPath();
    const predicate = (path && terminalPredicate(path)) ?? this.propertyShapes[0];
    return propertyDescription({
      term: predicate,
      propertyShape: this,
      languages,
    });
  }

  /**
   * The widget for this property (SHACL UI 5): the shape's pinned widget for the mode when this
   * element's widget set implements it and it is accepted, else the best scoring widget the set
   * implements - scored against the mode's own split of this.scoresGraph (see scoring/split.ts).
   * `widgetPredicate` names the mode (shui:editor, shui:viewer or st:facet). `valueNode` is the
   * current value to also score against each matcher's shui:dataGraphShape - omit it to score on
   * the property shape(s) alone (e.g. before a value exists yet). `report` receives what
   * selection reports (see scoring/report.ts) - Environment.onWidgetReport.
   */
  async widget({
    widgetPredicate,
    valueNode,
    report,
  }: {
    widgetPredicate: Term;
    valueNode?: Term;
    report?: WidgetReporter;
  }): Promise<NamedNode | undefined> {
    const mode = this.#widgetMode(widgetPredicate);
    const { shapeNode, shapesGraph } = this.widgetShapeSource();
    return select({
      focusNode: this.scoredValueNode(widgetPredicate, valueNode),
      dataGraph: this.dataGraph,
      shapeNode,
      shapesGraph,
      scoringGraph: this.scoringGraph(widgetPredicate),
      mode,
      isImplemented: (widget) =>
        getWidgetComponent(mode, widget, this.widgetRegistry) !== undefined,
      report,
      shapes: this.propertyShapes,
    });
  }

  /**
   * Every widget the scoring system ranks for this property (the score function, SHACL UI 4.5),
   * best first - including widgets this element's widget set doesn't implement, which callers
   * offering alternatives filter out (see useWidgets).
   */
  async widgets({
    widgetPredicate,
    valueNode,
  }: {
    widgetPredicate: Term;
    valueNode?: Term;
  }): Promise<WidgetScoreResult[]> {
    const { shapeNode, shapesGraph } = this.widgetShapeSource();
    return score({
      focusNode: this.scoredValueNode(widgetPredicate, valueNode),
      dataGraph: this.dataGraph,
      shapeNode,
      shapesGraph,
      scoringGraph: this.scoringGraph(widgetPredicate),
    });
  }

  /** The scoring graph of the mode `widgetPredicate` names: this.scoresGraph's split for it. */
  scoringGraph(widgetPredicate: Term): RdfStore {
    return scoringGraphFor(
      this.scoresGraph,
      this.widgetRegistry,
      this.#widgetMode(widgetPredicate),
    );
  }

  #widgetMode(widgetPredicate: Term): WidgetMode {
    const mode = widgetModeForPredicate(widgetPredicate);
    if (!mode) throw new Error(`Not a widget predicate: ${widgetPredicate.value}`);
    return mode;
  }

  /**
   * The value widget scoring validates as its focus node. A value that occurs nowhere in the data
   * graph is a new value being entered - the empty widget's fresh default term (an empty literal
   * that isn't a valid xsd:date yet, a new blank node) - so it is scored without a focus node, as
   * the spec's Accept Function prescribes for a new value: only shui:shapesGraphShape is checked.
   * Editors only: view mode also shows values that aren't in the data graph, such as a composed
   * st:mergeTemplate value, and those are real values to score.
   */
  scoredValueNode(widgetPredicate: Term, valueNode: Term | undefined): Term | undefined {
    if (!valueNode || !widgetPredicate.equals(shui("editor"))) return valueNode;
    const inDataGraph =
      this.dataGraph.getQuads(null, null, valueNode).length > 0 ||
      (valueNode.termType !== "Literal" &&
        this.dataGraph.getQuads(valueNode as Quad_Subject).length > 0);
    return inDataGraph ? valueNode : undefined;
  }

  /**
   * The term a fresh, not-yet-filled-in value for this property should start as - resolved via
   * the widget that would be picked for this property with no value yet (see widget()), then its
   * own createTerm if declared, otherwise the generic shape-derived default (see
   * widgets/defaultTerm.ts). `undefined` when no widget can be resolved at all.
   */
  async getDefaultObject(contentLanguage: BCP47): Promise<Term | undefined> {
    const widget = await this.widget({
      widgetPredicate: shui("editor"),
    });
    if (!widget || widget.termType !== "NamedNode") return undefined;
    return createDefaultTerm(widget, this, { contentLanguage });
  }

  /**
   * The shape node (and the graph it lives in) widget scoring validates against. The scoring
   * system validates a single shape node's own direct triples (sh:datatype, sh:class,
   * shui:editor, ...) - so a grouped element backed by more than one property shape needs those
   * triples merged onto one synthetic node first, for the same reason get() merges their values:
   * SHACL treats repeated constraints conjunctively whether declared on one shape or several.
   * (get()'s own per-predicate merge table and this merged shape are deliberately two separate
   * mechanisms: scoring needs a real shape node shacl-engine can validate, not resolved values.)
   *
   * Built once per element and reused, so the synthetic node/store keep one identity -
   * scoring/helpers.ts's validation cache is keyed on the target graph's identity, and a fresh
   * store per call meant it never hit. Besides each shape's own direct triples, the closure of
   * blank nodes reachable from them is copied too (e.g. the rdf:first/rdf:rest cells of a
   * list-valued SHACL 1.2 sh:datatype/sh:nodeKind, which widget-scoring.ttl walks via
   * rdf:rest* / rdf:first) - without it the merged node would point at list heads whose cells
   * don't exist in the merged graph. Named-node objects (classes, datatypes) stay plain references.
   */
  widgetShapeSource(): { shapeNode: Term; shapesGraph: RdfStore } {
    if (this.#widgetShapeSource) return this.#widgetShapeSource;

    if (this.propertyShapes.length === 1) {
      this.#widgetShapeSource = {
        shapeNode: this.propertyShapes[0],
        shapesGraph: this.shapesGraph,
      };
      return this.#widgetShapeSource;
    }

    // Shared by every element on these same property shapes (every focus node, every resource
    // rendered with this shapes graph), not just this one - same identity-for-caching reason.
    this.#widgetShapeSource = memoByShapes(this, "widgetShapeSource", () =>
      this.#mergedWidgetShapeSource(),
    );
    return this.#widgetShapeSource;
  }

  #mergedWidgetShapeSource(): { shapeNode: Term; shapesGraph: RdfStore } {
    const synthetic = factory.blankNode();
    const merged = RdfStore.createDefault();
    const copied = new Set<string>();
    const pending: Term[] = [];
    for (const shape of this.propertyShapes) {
      for (const quad of this.shapesGraph.getQuads(shape)) {
        merged.addQuad(factory.quad(synthetic, quad.predicate, quad.object));
        if (quad.object.termType === "BlankNode") pending.push(quad.object);
      }
    }
    while (pending.length) {
      const node = pending.pop()!;
      if (copied.has(node.value)) continue;
      copied.add(node.value);
      for (const quad of this.shapesGraph.getQuads(node)) {
        merged.addQuad(quad);
        if (quad.object.termType === "BlankNode") pending.push(quad.object);
      }
    }

    return { shapeNode: synthetic, shapesGraph: merged };
  }
}

// The concrete predicate path to actually write through for a given (possibly-alternative) path -
// see structure/paths/alternativePathBranches.ts. Resolves to `path` unchanged unless it's a
// top-level sh:alternativePath whose every branch is a plain predicate; anything else (any other
// path type, or a "complex" alternative) falls straight through to insertPropertyPath/
// replacePropertyPath/removePropertyPath's own existing behavior, including their throw for "no
// single, well-defined place to write to". `value` is the value already being written/removed,
// when there is one (omitted for addObject, and for replaceObject's not-yet-existing-anywhere
// case) - when given, whichever branch already holds it wins over defaultWriteBranch's "first
// non-empty branch" fallback.
function resolveAlternativeWritePath(
  element: PropertyUIElement,
  path: PropertyPath,
  value?: Term,
): PropertyPath {
  const branches = switchableAlternativeBranches(path);
  if (!branches) return path;

  const branch =
    (value && branchHoldingValue(branches, element.focusNode, element.dataGraph, value)) ??
    defaultWriteBranch(branches, element.focusNode, element.dataGraph);
  return { type: "predicate", predicate: branch };
}

// The RDF property a path ultimately reads from - e.g. for a sequence path the last step, since
// that is the property whose rdfs:label best represents the whole path. sh:alternativePath has no
// single terminal property (each branch is a distinct, equally valid option), so it resolves to
// nothing rather than arbitrarily picking one branch's label.
function terminalPredicate(path: PropertyPath): NamedNode | undefined {
  switch (path.type) {
    case "predicate":
      return path.predicate;
    case "sequence": {
      const last = path.items.at(-1);
      return last && terminalPredicate(last);
    }
    case "inverse":
    case "zeroOrMore":
    case "oneOrMore":
    case "zeroOrOne":
      return terminalPredicate(path.path);
    case "alternative":
      return undefined;
  }
}
