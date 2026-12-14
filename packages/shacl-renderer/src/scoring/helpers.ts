import type { NamedNode, Quad_Subject, Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { rdf, rdfs, sh, shui } from "@/helpers/namespaces.ts";
import { expandListOrTerm } from "@/helpers/expandListOrTerm.ts";
import { createReactiveCache } from "@/helpers/reactiveCache.ts";
import { validate, type ValidateProps } from "@/validation/validate.ts";
import { termKey } from "@/helpers/termKey.ts";
import { XsdValidation } from "rdf-validation";
import {
  compareCodePoints,
  compareExactDecimal,
  compareMatcherNodes,
  parseExactDecimal,
  type ExactDecimal,
} from "@/scoring/order.ts";
import { MalformedWidgetMatcherError } from "@/scoring/validateMatchers.ts";

/**
 * A widget matcher's shapes, read off the scoring graph once (the graph is static, and the score
 * function would otherwise look them up for every matcher on every call).
 */
export type MatcherShapes = {
  dataGraphShapes: Term[];
  shapesGraphShapes: Term[];
};

function matcherShapes(scoringGraph: RdfStore, matcher: Term): MatcherShapes {
  return {
    dataGraphShapes: objects(scoringGraph, matcher, shui("dataGraphShape")),
    shapesGraphShapes: objects(scoringGraph, matcher, shui("shapesGraphShape")),
  };
}

/** One shui:WidgetScore of a scoring graph, with its widget, score and shapes read off it. */
export type OrderedWidgetScore = MatcherShapes & {
  widgetScore: Term;
  widget: NamedNode;
  // For display; the order itself is decided on `exact`, see compareScored.
  score: number;
  exact: ExactDecimal;
};

/**
 * The score function's order (SHACL UI 4.5, step 2): descending shui:score, then the shui:widget
 * IRIs by Unicode code point. Two WidgetScores of the same widget with the same score are then
 * ordered by their own IRI (see compareMatcherNodes) - the spec leaves that order open, yet the
 * result names the WidgetScore, so without it two implementations could return them swapped.
 */
export function compareScored(a: OrderedWidgetScore, b: OrderedWidgetScore): number {
  return (
    compareExactDecimal(b.exact, a.exact) ||
    compareCodePoints(a.widget.value, b.widget.value) ||
    compareMatcherNodes(a.widgetScore, b.widgetScore)
  );
}

// The ranking only depends on the scoring graph, which is a static store shared by every renderer
// (see split.ts) - yet the score function asks for it once per property and value. Cached per
// store identity; the store's size is kept alongside as a cheap guard for a caller-supplied
// scoresGraph that is mutated after the fact.
const orderedWidgetScoresCache = new WeakMap<
  RdfStore,
  { size: number; scores: OrderedWidgetScore[] }
>();

/**
 * Every shui:WidgetScore in the scoring graph, ordered by compareScored. Expects matchers that
 * validateMatchers() has accepted: exactly one IRI widget and one xsd:integer/xsd:decimal score.
 */
export function orderedWidgetScores(scoringGraph: RdfStore): OrderedWidgetScore[] {
  const cached = orderedWidgetScoresCache.get(scoringGraph);
  if (cached && cached.size === scoringGraph.size) return cached.scores;

  const scores = scoringGraph
    .getQuads(null, rdf("type"), shui("WidgetScore"))
    .map(({ subject: widgetScore }) => {
      const widget = scoringGraph.getQuads(widgetScore, shui("widget"))[0]?.object;
      const scoreTerm = scoringGraph.getQuads(widgetScore, shui("score"))[0]?.object;
      const exact = scoreTerm ? parseExactDecimal(scoreTerm.value) : undefined;
      if (widget?.termType !== "NamedNode" || !exact) {
        throw new MalformedWidgetMatcherError([`${widgetScore.value}: no valid widget or score`]);
      }
      return {
        widgetScore,
        widget,
        score: Number(scoreTerm!.value),
        exact,
        ...matcherShapes(scoringGraph, widgetScore),
      };
    })
    .sort(compareScored);
  orderedWidgetScoresCache.set(scoringGraph, {
    size: scoringGraph.size,
    scores,
  });
  return scores;
}

export type AcceptMatcher = MatcherShapes & { matcher: Term };

const acceptMatchersCache = new WeakMap<
  RdfStore,
  { size: number; byWidget: Map<string, AcceptMatcher[]> }
>();

/** The shui:WidgetAcceptMatcher instances of each widget, IRIs in code point order. */
export function acceptMatchers(scoringGraph: RdfStore, widget: Term): AcceptMatcher[] {
  let cached = acceptMatchersCache.get(scoringGraph);
  if (!cached || cached.size !== scoringGraph.size) {
    const byWidget = new Map<string, AcceptMatcher[]>();
    for (const { subject } of scoringGraph.getQuads(
      null,
      rdf("type"),
      shui("WidgetAcceptMatcher"),
    )) {
      const entry = {
        matcher: subject,
        ...matcherShapes(scoringGraph, subject),
      };
      for (const { object } of scoringGraph.getQuads(subject, shui("widget"))) {
        byWidget.set(object.value, [...(byWidget.get(object.value) ?? []), entry]);
      }
    }
    for (const matchers of byWidget.values()) {
      matchers.sort((a, b) => compareMatcherNodes(a.matcher, b.matcher));
    }
    cached = { size: scoringGraph.size, byWidget };
    acceptMatchersCache.set(scoringGraph, cached);
  }
  return cached.byWidget.get(widget.value) ?? [];
}

export { createReactiveCache, type ReactiveCache } from "@/helpers/reactiveCache.ts";

/**
 * Backs score.ts's cachedValidate() - keyed per whichever RdfStore is being validated against
 * (dataGraph or shapesGraph), so entries for the two never collide even though they share one
 * cache. A dataGraph's entries clear themselves on every write (see createReactiveCache above);
 * shapesGraph is read-only for an Environment's whole lifetime (never wrapped in makeReactive), so
 * getReactivity(shapesGraph) is always undefined and its entries simply memoize forever.
 */
export const shapeValidationCache = createReactiveCache<Promise<boolean>>();

// Constraint parameters that only ever look at the value node itself - never at a triple in the
// data graph (unlike e.g. sh:class, which reads the value's rdf:type, or anything path-based).
const VALUE_ONLY_PREDICATES: Set<string> = new Set(
  [
    "nodeKind",
    "datatype",
    "pattern",
    "flags",
    "minLength",
    "maxLength",
    "languageIn",
    "in",
    "hasValue",
    "minInclusive",
    "maxInclusive",
    "minExclusive",
    "maxExclusive",
    "name",
    "description",
    "message",
    "severity",
    "deactivated",
    "order",
    "group",
  ].map((name) => sh(name).value),
);
const LOGICAL_LIST_PREDICATES: Set<string> = new Set(
  ["or", "and", "xone"].map((name) => sh(name).value),
);
const IGNORED_PREDICATES: Set<string> = new Set([
  rdf("type").value,
  rdfs("label").value,
  rdfs("comment").value,
]);

// Of those, the ones that only look at a value's term type (and, for a literal, its datatype) -
// not at its lexical form, as sh:pattern or sh:in do.
const KIND_ONLY_PREDICATES: Set<string> = new Set(
  [
    "nodeKind",
    "datatype",
    "name",
    "description",
    "message",
    "severity",
    "deactivated",
    "order",
    "group",
  ].map((name) => sh(name).value),
);

// Of the value-only parameters, the ones a file extension test uses: the kind ones, and a
// sh:pattern (with its sh:flags) - that is only an extension test when its regex is one, see
// isExtensionPattern.
const EXTENSION_ONLY_PREDICATES: Set<string> = new Set([
  ...KIND_ONLY_PREDICATES,
  sh("pattern").value,
  sh("flags").value,
]);

// What usesOnly() calls each set of allowed parameters in its cache.
const ALLOWED_NAMES = new Map<Set<string>, string>([
  [VALUE_ONLY_PREDICATES, "value"],
  [KIND_ONLY_PREDICATES, "kind"],
  [EXTENSION_ONLY_PREDICATES, "extension"],
]);

const xsdValidation = new XsdValidation();

const shapeClassCache = new WeakMap<RdfStore, Map<string, boolean>>();

/**
 * Whether every constraint `shapeNode` declares - through sh:or/sh:and/sh:xone/sh:not too - uses
 * only `allowed` parameters. With VALUE_ONLY_PREDICATES: whether conformance depends on nothing but
 * the value node itself - true for all of the bundled scoring rules' data graph shapes
 * (shui:isString, shui:isIRI, shui:hasImageFileExtension, ...). Anything else (sh:class,
 * sh:property, a SPARQL constraint, an unknown parameter) counts as reading the data graph.
 */
function usesOnly(
  allowed: Set<string>,
  shapeNode: Term,
  shapesGraph: RdfStore,
  visiting = new Set<string>(),
): boolean {
  const key = `${ALLOWED_NAMES.get(allowed)} ${termKey(shapeNode)}`;
  let cache = shapeClassCache.get(shapesGraph);
  if (!cache) shapeClassCache.set(shapesGraph, (cache = new Map()));
  const cached = cache.get(key);
  if (cached !== undefined) return cached;
  if (visiting.has(key)) return false;
  visiting.add(key);

  const result = shapesGraph.getQuads(shapeNode as Quad_Subject).every(({ predicate, object }) => {
    if (IGNORED_PREDICATES.has(predicate.value) || allowed.has(predicate.value)) return true;
    if (predicate.equals(sh("not"))) return usesOnly(allowed, object, shapesGraph, visiting);
    if (LOGICAL_LIST_PREDICATES.has(predicate.value)) {
      return expandListOrTerm(object, shapesGraph).every((member) =>
        usesOnly(allowed, member, shapesGraph, visiting),
      );
    }
    return false;
  });
  cache.set(key, result);
  return result;
}

// Validation results for value-only shapes (see valueClassKey), shared by every data graph: the
// same value gets the same answer whichever resource it appears on, so the next resource rendered
// with the same widgets doesn't re-validate e.g. every string value against shui:isString. Scoped
// to the scoring graph (a shared, read-only store - see registry.ts's getScoringGraph) and capped,
// since the values a long-lived page sees are unbounded.
const valueOnlyResults = new WeakMap<RdfStore, Map<string, Promise<boolean>>>();
const VALUE_ONLY_RESULTS_KEPT = 5000;

// Results computed at build time for the bundled scoring graphs (see scoring/precomputed.ts),
// keyed like valueOnlyResults. Kept apart from it, so its cap never drops them. The size guards
// against a store that is changed after the results were seeded: they then no longer apply.
const valueOnlySeeds = new WeakMap<RdfStore, { size: number; results: Map<string, boolean> }>();

/**
 * Seeds the value-only validation results of `scoringGraph` (keys as valueOnlyResultKey gives
 * them), so cachedValidate answers those without running the SHACL engine. Only for results that
 * were computed against this very graph's contents - see scoring/precomputed.ts.
 */
export function seedValueOnlyResults(scoringGraph: RdfStore, results: Map<string, boolean>): void {
  valueOnlySeeds.set(scoringGraph, { size: scoringGraph.size, results });
}

/**
 * The key cachedValidate stores the result of validating `focusNode` against the value-only shape
 * `shapeNode` under: a value class (see valueClassKey) and the shape. Undefined when the shape
 * reads more than the value node itself (the data graph, sh:class, a path, ...).
 */
export function valueOnlyResultKey(
  focusNode: Term,
  shapeNode: Term,
  shapesGraph: RdfStore,
): string | undefined {
  const valueKey = valueClassKey(focusNode, shapeNode, shapesGraph);
  return valueKey === undefined ? undefined : `${valueKey}-${termKey(shapeNode)}`;
}

/**
 * validate() (validation/validate.ts), memoized per (targetGraph, focusNode, shapeNode) - see
 * shapeValidationCache. Only reached through scoringValidate, after its step 2: a non-literal
 * focus node here always occurs in targetGraph, which is what lets the value-only results below
 * be shared across data graphs.
 */
export async function cachedValidate(props: ValidateProps): Promise<boolean> {
  const { focusNode, targetGraph, shapeNode, shapesGraph } = props;
  if (!focusNode) return validate(props);

  const key = valueOnlyResultKey(focusNode, shapeNode, shapesGraph);
  if (key !== undefined) {
    const seeds = valueOnlySeeds.get(shapesGraph);
    const seeded = seeds?.size === shapesGraph.size ? seeds.results.get(key) : undefined;
    if (seeded !== undefined) return seeded;

    let results = valueOnlyResults.get(shapesGraph);
    if (!results) valueOnlyResults.set(shapesGraph, (results = new Map()));
    let result = results.get(key);
    if (!result) {
      if (results.size >= VALUE_ONLY_RESULTS_KEPT) results.clear();
      result = validate(props);
      results.set(key, result);
    }
    return result;
  }

  return shapeValidationCache.getOrCompute(
    targetGraph,
    `${termKey(focusNode)}-${termKey(shapeNode)}`,
    () => validate(props),
  );
}

/**
 * Which values a value-only shape can't tell apart, as a key: every value with the same key gets
 * the same answer from `shapeNode`.
 * - A shape that only checks a value's kind/datatype (shui:isIRI, shui:isDate, ...) answers the
 *   same for every IRI, every blank node, and every literal of one datatype whose lexical form is
 *   as well-formed (or not) - shacl-engine's sh:datatype is exactly "has the datatype and
 *   XsdValidation.validateSimple accepts it". A datatype that no sh:datatype in the graph names
 *   fails or passes every such shape alike, whatever its lexical form, so all of those share one
 *   key (see valueClasses).
 * - A shape that also tests a file extension (shui:hasImageFileExtension) adds the extension; an
 *   extension that none of the graph's extension patterns lists, or none at all, shares one key.
 * - Any other value-only shape (sh:pattern, sh:in, sh:minLength, ...) is keyed by the value itself.
 * Undefined when the shape reads more than the value node - see valueOnlyResultKey.
 */
export function valueClassKey(
  focusNode: Term,
  shapeNode: Term,
  shapesGraph: RdfStore,
): string | undefined {
  switch (shapeValueDependency(shapeNode, shapesGraph)) {
    case "kind":
      return kindKey(focusNode, shapesGraph);
    case "extension":
      return `${kindKey(focusNode, shapesGraph)}${extensionKey(focusNode, shapesGraph)}`;
    case "value":
      return termKey(focusNode);
    default:
      return undefined;
  }
}

/**
 * What of a value node `shapeNode` looks at: only its kind, its kind and file extension, the
 * value itself - or, undefined, more than the value node (see valueClassKey).
 */
export function shapeValueDependency(
  shapeNode: Term,
  shapesGraph: RdfStore,
): ValueDependency | undefined {
  if (!usesOnly(VALUE_ONLY_PREDICATES, shapeNode, shapesGraph)) return undefined;
  if (usesOnly(KIND_ONLY_PREDICATES, shapeNode, shapesGraph)) return "kind";
  if (
    usesOnly(EXTENSION_ONLY_PREDICATES, shapeNode, shapesGraph) &&
    hasOnlyExtensionPatterns(shapeNode, shapesGraph)
  ) {
    return "extension";
  }
  return "value";
}

/** A value's kind, as the kind-only shapes of `shapesGraph` see it - see valueClassKey. */
function kindKey(value: Term, shapesGraph: RdfStore): string {
  if (value.termType !== "Literal") return value.termType;
  if (!valueClasses(shapesGraph).datatypes.has(value.datatype.value)) return "Literal|*";
  return `Literal|${value.datatype.value}|${xsdValidation.validateSimple(value) ? 1 : 0}`;
}

/** A value's file extension, as the extension patterns of `shapesGraph` see it - see valueClassKey. */
function extensionKey(value: Term, shapesGraph: RdfStore): string {
  const dot = value.value.lastIndexOf(".");
  if (dot === -1) return "|*";
  const extension = value.value.slice(dot + 1);
  return valueClasses(shapesGraph).extensions.has(extension.toLowerCase())
    ? `|.${extension}`
    : "|*";
}

// The datatypes the sh:datatype constraints of a graph name, and the file extensions its
// extension patterns list (lower case): everything a kind-only or extension-only shape of that
// graph can tell values apart by. Every sh:datatype/sh:pattern of the graph counts, not only those
// of the shapes in use - more values are told apart than needed, never fewer.
export type ValueClasses = { datatypes: Set<string>; extensions: Set<string> };
const valueClassesCache = new WeakMap<RdfStore, { size: number; classes: ValueClasses }>();

export function valueClasses(shapesGraph: RdfStore): ValueClasses {
  const cached = valueClassesCache.get(shapesGraph);
  if (cached && cached.size === shapesGraph.size) return cached.classes;
  const datatypes = new Set(
    shapesGraph
      .getQuads(null, sh("datatype"))
      .flatMap(({ object }) => expandListOrTerm(object, shapesGraph))
      .map((datatype) => datatype.value),
  );
  const extensions = new Set<string>();
  for (const { object } of shapesGraph.getQuads(null, sh("pattern"))) {
    if (!EXTENSION_REGEX.test(object.value)) continue;
    // "\.(jpg|png)$" -> jpg, png
    for (const extension of object.value.slice(3, -2).split("|")) {
      extensions.add(extension.toLowerCase());
    }
  }
  const classes = { datatypes, extensions };
  valueClassesCache.set(shapesGraph, { size: shapesGraph.size, classes });
  return classes;
}

/**
 * A regex that only looks at what follows a value's last dot: \.(jpg|png)$ - alternatives without
 * a dot, anchored at the end. A value matches it exactly when the text after its last dot is one of
 * them (ignoring case with flag i), so that text is all it depends on. With flag m, $ also matches
 * before a line break, so it isn't one then.
 */
const EXTENSION_REGEX = /^\\\.\((?:[A-Za-z0-9]+\|)*[A-Za-z0-9]+\)\$$/;

/** Whether every sh:pattern in `shapeNode` (through sh:or/sh:and/sh:xone/sh:not too) is an extension test. */
function hasOnlyExtensionPatterns(shapeNode: Term, shapesGraph: RdfStore): boolean {
  return shapesGraph.getQuads(shapeNode as Quad_Subject).every(({ predicate, object }) => {
    if (predicate.equals(sh("pattern"))) return EXTENSION_REGEX.test(object.value);
    if (predicate.equals(sh("flags"))) return !object.value.includes("m");
    if (predicate.equals(sh("not"))) return hasOnlyExtensionPatterns(object, shapesGraph);
    if (LOGICAL_LIST_PREDICATES.has(predicate.value)) {
      return expandListOrTerm(object, shapesGraph).every((member) =>
        hasOnlyExtensionPatterns(member, shapesGraph),
      );
    }
    return true;
  });
}

// What of a value the widget-scoring rules of a scoring graph look at: only its kind, its kind and
// file extension, or more (its lexical form, or triples about it in the data graph).
export type ValueDependency = "kind" | "extension" | "value";
const valueDependencyCache = new WeakMap<RdfStore, { size: number; dependency: ValueDependency }>();

/**
 * The data graph shapes of every matcher of `scoringGraph` that could decide: the scores, and the
 * accept matchers.
 */
export function matcherDataGraphShapes(scoringGraph: RdfStore): Term[] {
  return [shui("WidgetScore"), shui("WidgetAcceptMatcher")]
    .flatMap((type) => scoringGraph.getQuads(null, rdf("type"), type))
    .flatMap(({ subject }) => objects(scoringGraph, subject, shui("dataGraphShape")));
}

function valueDependency(scoringGraph: RdfStore): ValueDependency {
  const cached = valueDependencyCache.get(scoringGraph);
  if (cached && cached.size === scoringGraph.size) return cached.dependency;

  let dependency: ValueDependency = "kind";
  for (const shape of matcherDataGraphShapes(scoringGraph)) {
    const shapeDependency = shapeValueDependency(shape, scoringGraph) ?? "value";
    if (shapeDependency === "kind") continue;
    if (shapeDependency === "extension") {
      dependency = "extension";
      continue;
    }
    dependency = "value";
    break;
  }
  valueDependencyCache.set(scoringGraph, {
    size: scoringGraph.size,
    dependency,
  });
  return dependency;
}

/**
 * A key for `value` that every widget matcher of `scoringGraph` treats the same as the value
 * itself: a stand-in, so the values of a property share one scoring instead of each having their
 * own. When the matchers only check a value's kind, every value of that kind gets the same key -
 * "Ada"@nl and "Bob"@nl are a literal of rdf:langString - and when they also test a file extension
 * (shui:hasImageFileExtension), its extension is kept: "ada.jpg" and "bob.jpg" share a key, "Ada"
 * has another (see valueClassKey for the datatypes and extensions no matcher names). A matcher that looks at more (sh:pattern, sh:minLength, sh:in, sh:class, ...) makes
 * it the value itself again. For an IRI or blank node, whether it occurs in `dataGraph` is part
 * of the key too: the validation function rejects one that doesn't (see scoringValidate).
 */
export function scoringValueKey(value: Term, scoringGraph: RdfStore, dataGraph: RdfStore): string {
  // getQuads rather than occursIn's readQuads: a reactive data graph tracks getQuads, so the key
  // changes once the value turns up in the data.
  const occurrence =
    value.termType === "Literal"
      ? ""
      : dataGraph.getQuads(value as Quad_Subject).length > 0 ||
          dataGraph.getQuads(null, null, value).length > 0
        ? "|occurs"
        : "|absent";
  const dependency = valueDependency(scoringGraph);
  if (dependency === "value") return `${termKey(value)}${occurrence}`;
  // The value classes cachedValidate keys its results by (see valueClassKey).
  const kind = `${kindKey(value, scoringGraph)}${occurrence}`;
  if (dependency === "kind") return kind;
  return `${kind}${extensionKey(value, scoringGraph)}`;
}

export const hasType = (graph: RdfStore, subject: Term, type: Term): boolean =>
  graph.getQuads(subject, rdf("type"), type).length > 0;

export const objects = (graph: RdfStore, subject: Term, predicate: Term): Term[] =>
  graph.getQuads(subject, predicate).map((quad) => quad.object);

/**
 * The validation function of SHACL UI 4.3. Step 1 (no shape node: true) is allValid's empty
 * list; this is steps 2-5 for one shape node:
 * 2. a focus node that is not a literal and does not occur in the target graph never conforms;
 * 3-5. otherwise the result of standard SHACL validation (a malformed shape logs a warning and
 *    gives false, see validation/validate.ts).
 * Step 2 says "is not a subject in the target graph". Here that is read as "is not a node of the
 * target graph" - a subject or an object of one of its triples, RDF's own definition of a graph's
 * nodes: in widget scoring the focus node is a value node, which is an object by definition and
 * only also a subject when the data describes it. Read as "subject" only, an IRI value linking to
 * something described elsewhere (an image URL, a concept in another dataset, a class) would fail
 * every data graph shape. Step 2 still keeps a node that appears nowhere in the data - a
 * placeholder for a new value - from conforming by accident.
 * Step 2 lives here rather than in validation/validate.ts, which the sh:or branch detection and
 * sh:targetWhere also use, where it doesn't apply.
 */
export async function scoringValidate(
  props: ValidateProps & { focusNode: Term; staticTarget?: boolean },
): Promise<boolean> {
  const { focusNode, targetGraph, staticTarget, ...rest } = props;
  if (
    focusNode.termType !== "Literal" &&
    !(staticTarget ? occursInMemoized : occursIn)(targetGraph, focusNode)
  ) {
    return false;
  }
  return cachedValidate({ ...rest, focusNode, targetGraph });
}

// readQuads is lazy: the first triple settles it, without collecting every triple of the node.
const occursIn = (graph: RdfStore, node: Term): boolean =>
  !graph.readQuads(node).next().done || !graph.readQuads(null, null, node).next().done;

// The shapes graph doesn't change while an Environment lives (a change re-preprocesses it into a
// new store), and step 2 asks about the same shape node for every matcher - so its answer is kept,
// per graph, with the graph's size as a guard like the other caches here.
const occurrenceCache = new WeakMap<RdfStore, { size: number; nodes: Map<string, boolean> }>();
function occursInMemoized(graph: RdfStore, node: Term): boolean {
  let cached = occurrenceCache.get(graph);
  if (!cached || cached.size !== graph.size) {
    occurrenceCache.set(graph, (cached = { size: graph.size, nodes: new Map() }));
  }
  const key = termKey(node);
  let result = cached.nodes.get(key);
  if (result === undefined) cached.nodes.set(key, (result = occursIn(graph, node)));
  return result;
}

/**
 * Whether focusNode conforms to every one of shapeNodes, stopping at the first failure - the
 * validation function for a matcher's shui:dataGraphShape or shui:shapesGraphShape values. No
 * values at all means no shape node: true (step 1). More than one value - a case the spec leaves
 * open - means all of them have to conform.
 */
export async function allValid(
  // staticTarget: targetGraph is the shapes graph, which doesn't change - see occursInMemoized.
  props: Omit<ValidateProps, "shapeNode"> & {
    focusNode: Term;
    staticTarget?: boolean;
  },
  shapeNodes: Term[],
): Promise<boolean> {
  for (const shapeNode of shapeNodes) {
    if (!(await scoringValidate({ ...props, shapeNode }))) return false;
  }
  return true;
}
