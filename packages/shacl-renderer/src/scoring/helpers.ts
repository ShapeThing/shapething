import type { Quad_Subject, Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { rdf, rdfs, sh, shui } from "@/helpers/namespaces.ts";
import { expandListOrTerm } from "@/helpers/expandListOrTerm.ts";
import { createReactiveCache } from "@/helpers/reactiveCache.ts";
import { validate, type ValidateProps } from "@/validation/validate.ts";
import { termKey } from "@/helpers/termKey.ts";
import { XsdValidation } from "rdf-validation";

/**
 * The one ranking order both select() and score() use: descending shui:score, ties broken by the
 * widget's own IRI (ascending) - never by quad/glob order, which depends on which widget folders
 * happen to exist and how the scoring graph was concatenated, so two equally-scored widgets would
 * otherwise swap winners for reasons unrelated to the shapes being rendered.
 */
export function compareScored(
  a: { score: number; widget: Term },
  b: { score: number; widget: Term },
): number {
  if (a.score !== b.score) return b.score - a.score;
  if (a.widget.value === b.widget.value) return 0;
  return a.widget.value < b.widget.value ? -1 : 1;
}

type OrderedWidgetScores = Array<{ widgetScore: Term; widget: Term; score: number }>;

// The ranking only depends on the scoring graph, which is a static store shared by every renderer
// (see registry.ts's getScoringGraph) - yet select()/score() ask for it once per property and
// value. Cached per store identity and predicate; the store's size is kept alongside as a cheap
// guard for a caller-supplied scoresGraph that is mutated after the fact.
const orderedWidgetScoresCache = new WeakMap<
  RdfStore,
  Map<string, { size: number; scores: OrderedWidgetScores }>
>();

/**
 * All shui:WidgetScore rules for the given mode (widgetPredicate), ordered by compareScored.
 * Throws on a rule without a numeric shui:score.
 */
export function orderedWidgetScores(
  scoringGraph: RdfStore,
  widgetPredicate: Term,
): OrderedWidgetScores {
  let byPredicate = orderedWidgetScoresCache.get(scoringGraph);
  if (!byPredicate) {
    byPredicate = new Map();
    orderedWidgetScoresCache.set(scoringGraph, byPredicate);
  }
  const cached = byPredicate.get(widgetPredicate.value);
  if (cached && cached.size === scoringGraph.size) return cached.scores;

  const scores = computeOrderedWidgetScores(scoringGraph, widgetPredicate);
  byPredicate.set(widgetPredicate.value, { size: scoringGraph.size, scores });
  return scores;
}

function computeOrderedWidgetScores(
  scoringGraph: RdfStore,
  widgetPredicate: Term,
): OrderedWidgetScores {
  return scoringGraph
    .getQuads(null, widgetPredicate)
    .filter((quad) => hasType(scoringGraph, quad.subject, shui("WidgetScore")))
    .map((quad) => {
      const widgetScore = quad.subject;
      const [scoreQuad] = scoringGraph.getQuads(widgetScore, shui("score"));
      const score = scoreQuad ? parseFloat(scoreQuad.object.value) : NaN;

      if (isNaN(score)) {
        throw new Error(`Invalid Widget Score definition for ${widgetScore.value}`);
      }

      return { widgetScore, widget: quad.object, score };
    })
    .sort(compareScored);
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

// Validation results for value-only shapes (see isValueOnlyShape), shared by every data graph: the
// same value gets the same answer whichever resource it appears on, so the next resource rendered
// with the same widgets doesn't re-validate e.g. every string value against shui:isString. Scoped
// to the scoring graph (a shared, read-only store - see registry.ts's getScoringGraph) and capped,
// since the values a long-lived page sees are unbounded.
const valueOnlyResults = new WeakMap<RdfStore, Map<string, Promise<boolean>>>();
const VALUE_ONLY_RESULTS_KEPT = 5000;

/** validate() (validation/validate.ts), memoized per (targetGraph, focusNode, shapeNode) - see helpers.ts's shapeValidationCache. */
export async function cachedValidate(props: ValidateProps): Promise<boolean> {
  const { focusNode, targetGraph, shapeNode, shapesGraph } = props;
  if (!focusNode) return validate(props);

  if (usesOnly(VALUE_ONLY_PREDICATES, shapeNode, shapesGraph)) {
    let results = valueOnlyResults.get(shapesGraph);
    if (!results) valueOnlyResults.set(shapesGraph, (results = new Map()));
    // A shape checking only a value's kind/datatype (shui:isIRI, shui:isDate, ...) gives the same
    // answer for every IRI, every blank node, and every literal of one datatype whose lexical form
    // is as well-formed (or not) - shacl-engine's sh:datatype is exactly "has the datatype and
    // XsdValidation.validateSimple accepts it". So a new resource's values mostly reuse earlier
    // answers. Lexical-form shapes (sh:pattern, sh:in, ...) stay keyed by the value itself.
    const valueKey = !usesOnly(KIND_ONLY_PREDICATES, shapeNode, shapesGraph)
      ? termKey(focusNode)
      : focusNode.termType === "Literal"
        ? `Literal|${focusNode.datatype.value}|${xsdValidation.validateSimple(focusNode) ? 1 : 0}`
        : focusNode.termType;
    const key = `${valueKey}-${termKey(shapeNode)}`;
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

// What of a value the widget-scoring rules of one widget predicate look at: only its kind, its kind
// and file extension, or more (its lexical form, or triples about it in the data graph).
type ValueDependency = "kind" | "extension" | "value";
const valueDependencyCache = new WeakMap<
  RdfStore,
  Map<string, { size: number; dependency: ValueDependency }>
>();

function valueDependency(scoringGraph: RdfStore, widgetPredicate: Term): ValueDependency {
  let byPredicate = valueDependencyCache.get(scoringGraph);
  if (!byPredicate) valueDependencyCache.set(scoringGraph, (byPredicate = new Map()));
  const cached = byPredicate.get(widgetPredicate.value);
  if (cached && cached.size === scoringGraph.size) return cached.dependency;

  // The data graph shapes of every rule that could decide: the scores, and the accept matchers.
  const shapes = [
    ...orderedWidgetScores(scoringGraph, widgetPredicate).map(({ widgetScore }) => widgetScore),
    ...scoringGraph
      .getQuads(null, widgetPredicate)
      .map(({ subject }) => subject)
      .filter((matcher) => hasType(scoringGraph, matcher, shui("WidgetAcceptMatcher"))),
  ].flatMap((matcher) => objects(scoringGraph, matcher, shui("dataGraphShape")));

  let dependency: ValueDependency = "kind";
  for (const shape of shapes) {
    if (usesOnly(KIND_ONLY_PREDICATES, shape, scoringGraph)) continue;
    if (
      usesOnly(EXTENSION_ONLY_PREDICATES, shape, scoringGraph) &&
      hasOnlyExtensionPatterns(shape, scoringGraph)
    ) {
      dependency = "extension";
      continue;
    }
    dependency = "value";
    break;
  }
  byPredicate.set(widgetPredicate.value, { size: scoringGraph.size, dependency });
  return dependency;
}

/**
 * A key for `value` that every widget-scoring rule of `widgetPredicate` treats the same as the
 * value itself: a stand-in, so the values of a property share one scoring instead of each having
 * their own. When the rules only check a value's kind, every value of that kind gets the same key -
 * "Ada"@nl and "Bob"@nl are a literal of rdf:langString - and when they also test a file
 * extension (shui:hasImageFileExtension), its extension is kept: "ada.jpg" and "bob.jpg" share a
 * key, "Ada" has another. A rule that looks at more (sh:pattern, sh:minLength, sh:in, sh:class,
 * ...) makes it the value itself again.
 */
export function scoringValueKey(
  value: Term,
  scoringGraph: RdfStore,
  widgetPredicate: Term,
): string {
  const dependency = valueDependency(scoringGraph, widgetPredicate);
  if (dependency === "value") return termKey(value);
  // As cachedValidate's key for a kind-only shape: sh:datatype also checks the lexical form is
  // well-formed for it.
  const kind =
    value.termType === "Literal"
      ? `Literal|${value.datatype.value}|${xsdValidation.validateSimple(value) ? 1 : 0}`
      : value.termType;
  if (dependency === "kind") return kind;
  const dot = value.value.lastIndexOf(".");
  return dot === -1 ? `${kind}|` : `${kind}|.${value.value.slice(dot + 1)}`;
}

export const hasType = (graph: RdfStore, subject: Term, type: Term): boolean =>
  graph.getQuads(subject, rdf("type"), type).length > 0;

export const objects = (graph: RdfStore, subject: Term, predicate: Term): Term[] =>
  graph.getQuads(subject, predicate).map((quad) => quad.object);

/** Whether focusNode conforms to every one of shapeNodes, stopping at the first failure. */
export async function allValid(
  props: Omit<ValidateProps, "shapeNode">,
  shapeNodes: Term[],
): Promise<boolean> {
  for (const shapeNode of shapeNodes) {
    if (!(await cachedValidate({ ...props, shapeNode }))) return false;
  }
  return true;
}
