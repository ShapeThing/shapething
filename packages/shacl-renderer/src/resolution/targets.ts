import type { Quad_Object, Quad_Subject, Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { dedupeTerms } from "@/helpers/dedupeTerms.ts";
import { rdf, rdfs, sh, st } from "@/helpers/namespaces.ts";
import { getRdfList } from "@/helpers/rdfList.ts";
import { termKey } from "@/helpers/termKey.ts";
import { validate } from "@/validation/validate.ts";
import { type PropertyPath, parsePropertyPath } from "@/structure/paths/parsePropertyPath.ts";
import { listHeadPath } from "@/structure/paths/listPath.ts";
import { toSparql } from "@/structure/paths/toSparql.ts";
import { walkPropertyPath } from "@/structure/paths/walkPropertyPath.ts";
import { groupShapesByPath, walkShapeComposition } from "@/structure/shapeComposition.ts";

/**
 * Every class reachable from `classIri` by walking rdfs:subClassOf downward (i.e. every subclass,
 * transitively), plus `classIri` itself - the class-hierarchy half of the spec's "SHACL instance"
 * definition that 3.1.3.2/3.1.3.3 build on. The spec's own note on class-based targets says
 * rdfs:subClassOf triples are normatively expected in the data graph but may also be queried from
 * the shapes graph - this codebase's own fixtures generally declare ontology structure in the
 * shapes graph instead (see SubClassEditor's own downward walk), so both are searched here.
 * Cycle-safe: a class already seen is never re-queried, so a cyclical subClassOf graph terminates.
 */
export function descendantClasses(classIri: Term, graphs: RdfStore[]): Term[] {
  const seen = new Set<string>([classIri.value]);
  const result: Term[] = [classIri];
  let frontier = [classIri];

  while (frontier.length > 0) {
    const next: Term[] = [];
    for (const node of frontier) {
      for (const graph of graphs) {
        for (const quad of graph.getQuads(null, rdfs("subClassOf"), node)) {
          if (seen.has(quad.subject.value)) continue;
          seen.add(quad.subject.value);
          result.push(quad.subject);
          next.push(quad.subject);
        }
      }
    }
    frontier = next;
  }

  return result;
}

/**
 * 3.1.3.2 Class-based Targets' core building block: every SHACL instance of `classIri` in
 * `dataGraph` - every node with an rdf:type triple whose object is `classIri` itself or one of its
 * (transitive) rdfs:subClassOf descendants. Reusable directly by anything that needs "existing
 * instances of a class" without going through a shape's own sh:targetClass declaration at all
 * (e.g. InstancesSelectEditor's/AutoCompleteEditor's own instance pickers, which key off a
 * property's sh:class instead) - not just targetsOfShape below.
 */
export function shaclInstancesOfClass(
  classIri: Term,
  dataGraph: RdfStore,
  shapesGraph: RdfStore,
): Quad_Subject[] {
  const classes = descendantClasses(classIri, [dataGraph, shapesGraph]);
  return dedupeTerms(
    classes.flatMap((classTerm) =>
      dataGraph.getQuads(null, rdf("type"), classTerm).map((quad) => quad.subject),
    ),
  ) as Quad_Subject[];
}

/** Every shape node in `shapesGraph` that declares `sh:targetClass classIri` directly (3.1.3.2). */
export function shapesTargetingClass(classIri: Term, shapesGraph: RdfStore): Quad_Subject[] {
  return shapesGraph.getQuads(null, sh("targetClass"), classIri).map((quad) => quad.subject);
}

/**
 * Every shape node that covers `classIri` as a whole: an explicit sh:targetClass (3.1.3.2)
 * declarer, or classIri acting as its own implicit class-shape/sh:ShapeClass (3.1.3.3).
 */
export function shapesForClass(classIri: Term, shapesGraph: RdfStore): Quad_Subject[] {
  const nodes = shapesTargetingClass(classIri, shapesGraph);
  if (classIri.termType !== "NamedNode" && classIri.termType !== "BlankNode") return nodes;

  const isShapeClass = shapesGraph.getQuads(classIri, rdf("type"), sh("ShapeClass")).length > 0;
  const isExplicitShapeAndClass =
    (shapesGraph.getQuads(classIri, rdf("type"), sh("NodeShape")).length > 0 ||
      shapesGraph.getQuads(classIri, rdf("type"), sh("PropertyShape")).length > 0) &&
    shapesGraph.getQuads(classIri, rdf("type"), rdfs("Class")).length > 0;
  if (isShapeClass || isExplicitShapeAndClass) nodes.push(classIri);

  return nodes;
}

/**
 * Upward counterpart of descendantClasses: every class `classIri` is (transitively) an
 * rdfs:subClassOf, nearest first, excluding `classIri` itself. Same both-graphs lookup (6.3
 * subClassOfInShapesGraph) and cycle guard.
 */
export function ancestorClasses(classIri: Term, graphs: RdfStore[]): Term[] {
  const seen = new Set<string>([termKey(classIri)]);
  const result: Term[] = [];
  let frontier = [classIri];

  while (frontier.length > 0) {
    const next: Term[] = [];
    for (const node of frontier) {
      if (node.termType !== "NamedNode" && node.termType !== "BlankNode") continue;
      for (const graph of graphs) {
        for (const quad of graph.getQuads(node, rdfs("subClassOf"))) {
          const key = termKey(quad.object);
          if (seen.has(key)) continue;
          seen.add(key);
          result.push(quad.object);
          next.push(quad.object);
        }
      }
    }
    frontier = next;
  }

  return result;
}

/**
 * `nodeShapes` plus every shape covering a superclass of a class one of them covers (its
 * sh:targetClass values, or itself as an implicit class-shape). An instance of a subclass is a
 * SHACL instance of every superclass (3.1.3.2), so each superclass's shape targets it too - this
 * lets a caller name only the most specific shape (e.g. ManagerShape) and still get the whole
 * Person → Employee → Manager chain. The given shapes keep their order and come first (so e.g.
 * NodeUIElement.description() still prefers the most specific shape's text), followed by the
 * inherited ones, nearest superclass first.
 */
export function withSuperClassShapes(
  nodeShapes: Quad_Subject[],
  shapesGraph: RdfStore,
  dataGraph: RdfStore,
): Quad_Subject[] {
  const inherited: Quad_Subject[] = [];
  for (const shapeNode of nodeShapes) {
    const classes = [
      ...shapesGraph.getQuads(shapeNode, sh("targetClass")).map((quad) => quad.object),
      ...(shapesForClass(shapeNode, shapesGraph).some((node) => node.equals(shapeNode))
        ? [shapeNode]
        : []),
    ];
    for (const classIri of classes) {
      for (const ancestor of ancestorClasses(classIri, [shapesGraph, dataGraph])) {
        inherited.push(...shapesForClass(ancestor, shapesGraph));
      }
    }
  }
  return dedupeTerms([...nodeShapes, ...inherited]) as Quad_Subject[];
}

/**
 * 3.1.3 Targets: the full target node set of `shapeNode` - every kind of target declaration SHACL
 * Core defines, except 3.1.3.6 (sh:targetWhere, see below). This is the one place in the codebase
 * that should compute "what does this shape apply to" - callers that only need one specific slice
 * of it (e.g. label.ts's "which shape describes values of this class" reverse lookup, or a picker
 * widget's "which existing nodes could I offer") should still prefer shaclInstancesOfClass/
 * shapesTargetingClass above directly rather than re-deriving their own graph-pattern queries.
 *
 * 3.1.3.6 (sh:targetWhere) is deliberately not covered here: unlike the other five kinds, a where
 * target's value is itself a shape (spec: "the set of nodes in a data graph DG that conform to w"),
 * so establishing whether one candidate conforms means real SHACL shape validation via a
 * shacl-engine Engine, not a plain graph-pattern lookup - and discovering the *whole* target set
 * would mean checking every dataGraph candidate against it (the spec's own performance note flags
 * this as the expensive case). See shapesWhereTargetingFocusNode below for the one-known-candidate
 * case every current caller actually needs instead.
 */
export function targetsOfShape(
  shapeNode: Quad_Subject,
  shapesGraph: RdfStore,
  dataGraph: RdfStore,
): Term[] {
  const targets: Term[] = [];

  // 3.1.3.1 Node targets
  for (const quad of shapesGraph.getQuads(shapeNode, sh("targetNode"))) targets.push(quad.object);

  // 3.1.3.2 Class-based targets
  for (const quad of shapesGraph.getQuads(shapeNode, sh("targetClass"))) {
    targets.push(...shaclInstancesOfClass(quad.object, dataGraph, shapesGraph));
  }

  // 3.1.3.3 Implicit class targets (shapeNode is itself both a shape and a class) and sh:ShapeClass
  // (a syntactic shortcut for the same pattern - itself a subclass of both sh:NodeShape and
  // rdfs:Class, so a node merely typed sh:ShapeClass doesn't need a separate explicit sh:NodeShape/
  // rdfs:Class typing of its own).
  const isShapeClass = shapesGraph.getQuads(shapeNode, rdf("type"), sh("ShapeClass")).length > 0;
  const isExplicitShapeAndClass =
    (shapesGraph.getQuads(shapeNode, rdf("type"), sh("NodeShape")).length > 0 ||
      shapesGraph.getQuads(shapeNode, rdf("type"), sh("PropertyShape")).length > 0) &&
    shapesGraph.getQuads(shapeNode, rdf("type"), rdfs("Class")).length > 0;
  if (isShapeClass || isExplicitShapeAndClass) {
    targets.push(...shaclInstancesOfClass(shapeNode, dataGraph, shapesGraph));
  }

  // 3.1.3.4 Subjects-of targets
  for (const quad of shapesGraph.getQuads(shapeNode, sh("targetSubjectsOf"))) {
    if (quad.object.termType !== "NamedNode") continue;
    for (const dataQuad of dataGraph.getQuads(null, quad.object)) targets.push(dataQuad.subject);
  }

  // 3.1.3.5 Objects-of targets
  for (const quad of shapesGraph.getQuads(shapeNode, sh("targetObjectsOf"))) {
    if (quad.object.termType !== "NamedNode") continue;
    for (const dataQuad of dataGraph.getQuads(null, quad.object)) targets.push(dataQuad.object);
  }

  // 3.1.3.7 Explicit shape targets (sh:shape, declared in the DATA graph, pointing at this shape)
  for (const quad of dataGraph.getQuads(null, sh("shape"), shapeNode)) targets.push(quad.subject);

  return dedupeTerms(targets);
}

/**
 * Reverse lookup of targetsOfShape: every shape node in `shapesGraph` whose target set (3.1.3)
 * includes `node` - i.e. every shape that already applies to this one known node, rather than
 * "what does this shape apply to". Used by LabelViewer's Environment.enableViewInPlace to decide
 * whether an IRI value has a shape to render read-only in a modal, before bothering to build a
 * NodeUIElement for it.
 *
 * Candidate shapes are gathered from every SHACL Core predicate that can declare a target
 * (typing a shape sh:NodeShape/sh:PropertyShape alone doesn't - a shape only actually targets
 * something via one of these), then each candidate's full target set is checked for `node`.
 */
export function shapesTargetingNode(
  node: Term,
  shapesGraph: RdfStore,
  dataGraph: RdfStore,
): Quad_Subject[] {
  const candidateShapes = dedupeTerms([
    ...shapesGraph.getQuads(null, sh("targetClass")).map((quad) => quad.subject),
    ...shapesGraph.getQuads(null, sh("targetNode")).map((quad) => quad.subject),
    ...shapesGraph.getQuads(null, sh("targetSubjectsOf")).map((quad) => quad.subject),
    ...shapesGraph.getQuads(null, sh("targetObjectsOf")).map((quad) => quad.subject),
    ...dataGraph.getQuads(null, sh("shape")).map((quad) => quad.object),
  ]) as Quad_Subject[];

  // Checked from the node's side rather than by building every candidate's whole target set
  // (targetsOfShape) and searching it - that's every instance of every targeted class, per call,
  // and this runs once per IRI value LabelViewer/IRIEditor render. Same answer: `node` is a SHACL
  // instance of class C exactly when C is one of its own rdf:types or one of their ancestors.
  const isResource = node.termType === "NamedNode" || node.termType === "BlankNode";
  let classKeys: Set<string> | undefined;
  const isInstanceOf = (classIri: Term): boolean => {
    if (!isResource) return false;
    if (!classKeys) {
      const types = dataGraph.getQuads(node as Quad_Subject, rdf("type")).map((q) => q.object);
      classKeys = new Set(
        types
          .flatMap((type) => [type, ...ancestorClasses(type, [dataGraph, shapesGraph])])
          .map((type) => type.value),
      );
    }
    return classKeys.has(classIri.value);
  };

  return candidateShapes.filter((shapeNode) => {
    // 3.1.3.1 Node targets
    if (shapesGraph.getQuads(shapeNode, sh("targetNode"), node).length > 0) return true;
    // 3.1.3.2 Class-based targets
    for (const quad of shapesGraph.getQuads(shapeNode, sh("targetClass"))) {
      if (isInstanceOf(quad.object)) return true;
    }
    // 3.1.3.3 Implicit class targets / sh:ShapeClass (see targetsOfShape)
    if (isResource && isInstanceOf(shapeNode) && isImplicitClassShape(shapeNode, shapesGraph)) {
      return true;
    }
    // 3.1.3.4 Subjects-of / 3.1.3.5 Objects-of targets
    for (const quad of shapesGraph.getQuads(shapeNode, sh("targetSubjectsOf"))) {
      if (quad.object.termType !== "NamedNode" || !isResource) continue;
      if (dataGraph.getQuads(node as Quad_Subject, quad.object).length > 0) return true;
    }
    for (const quad of shapesGraph.getQuads(shapeNode, sh("targetObjectsOf"))) {
      if (quad.object.termType !== "NamedNode") continue;
      if (dataGraph.getQuads(null, quad.object, node as Quad_Object).length > 0) return true;
    }
    // 3.1.3.7 Explicit shape targets
    return (
      isResource && dataGraph.getQuads(node as Quad_Subject, sh("shape"), shapeNode).length > 0
    );
  });
}

function isImplicitClassShape(shapeNode: Term, shapesGraph: RdfStore): boolean {
  const isShapeClass = shapesGraph.getQuads(shapeNode, rdf("type"), sh("ShapeClass")).length > 0;
  return (
    isShapeClass ||
    ((shapesGraph.getQuads(shapeNode, rdf("type"), sh("NodeShape")).length > 0 ||
      shapesGraph.getQuads(shapeNode, rdf("type"), sh("PropertyShape")).length > 0) &&
      shapesGraph.getQuads(shapeNode, rdf("type"), rdfs("Class")).length > 0)
  );
}

/**
 * 3.1.3.6 Where Targets (sh:targetWhere), for one already-known candidate node - the sibling
 * shapesTargetingNode above deliberately excludes: every shape `s` in `shapesGraph` that declares
 * `sh:targetWhere w` where `focusNode` conforms to `w` (the where-target's value is itself a
 * shape - spec: "the set of nodes ... that conform to w" - not a SPARQL pattern despite the
 * predicate's name). Conformance is checked via validate() (validation/validate.ts), the same
 * shacl-engine-backed helper structure/choiceBranches.ts's detectActiveChoiceBranch uses to test a
 * focus node against a candidate branch shape - this is that same one-node check, just against
 * every sh:targetWhere value in the shapes graph instead of one sh:or/sh:xone's branch list.
 */
export async function shapesWhereTargetingFocusNode(
  focusNode: Term,
  shapesGraph: RdfStore,
  dataGraph: RdfStore,
): Promise<Quad_Subject[]> {
  const declarations = shapesGraph.getQuads(null, sh("targetWhere"));
  if (declarations.length === 0) return [];

  const matches: Quad_Subject[] = [];
  for (const quad of declarations) {
    const conforms = await validate({
      focusNode,
      targetGraph: dataGraph,
      shapeNode: quad.object,
      shapesGraph,
    });
    if (conforms) matches.push(quad.subject as Quad_Subject);
  }
  return dedupeTerms(matches) as Quad_Subject[];
}

/**
 * One property path a sh:targetWhere value shape inspects, walked from whatever node the parent
 * level reaches (the focus node itself at the top level), plus the paths that property shape's own
 * value-level sh:node/sh:and in turn inspect from each value at the end of `path` - so
 * `sh:property [ sh:path ex:address ; sh:node [ sh:property [ sh:path ex:country ] ] ]` depends
 * on the data exactly like the flat sequence path `(ex:address ex:country)` does.
 */
export type TargetWhereDependency = { path: PropertyPath; nested: TargetWhereDependency[] };

/**
 * Every property path a sh:targetWhere value shape inspects via sh:property/sh:path (walking
 * sh:and/sh:node the same way structure/childrenForShape.ts does, so a value shape built out of
 * other composed shapes is covered too), as whole parsed paths rather than just their first
 * predicate. Lets a caller re-run shapesWhereTargetingFocusNode only when a write could plausibly
 * change its answer, instead of on every write touching the focus node at all - the caller walks
 * each path through the data inside a tracked read, so every hop (not only the focus node's own
 * triples) is watched. See outputs/render/hooks/useTargetWhereFragments.tsx, the one caller.
 *
 * Deliberately conservative, not a full dependency solver: a sh:targetWhere value using a
 * construct with no sh:path at all (e.g. a bare sh:class check, sh:or/sh:xone/sh:not branches, or
 * a SPARQL-based constraint) is invisible to this walk and contributes nothing for it. An
 * unparseable sh:path (a half-edited shape, say) is skipped rather than thrown. A shape already on
 * the current walk is not re-entered, so a recursive shape terminates, at the cost of not watching
 * past its first recursion. Callers must treat an empty result as "couldn't narrow it down", not
 * "this shape never changes", and fall back to broad tracking.
 */
export function pathsReferencedByTargetWhereShapes(shapesGraph: RdfStore): TargetWhereDependency[] {
  const declarations = shapesGraph.getQuads(null, sh("targetWhere"));
  if (declarations.length === 0) return [];

  // Node-level: the paths `shapeNode` inspects from the node it's being validated against.
  function dependenciesOf(shapeNode: Term, ancestors: Set<string>): TargetWhereDependency[] {
    const key = termKey(shapeNode);
    if (ancestors.has(key)) return [];
    const inner = new Set(ancestors).add(key);
    const dependencies: TargetWhereDependency[] = [];

    for (const quad of shapesGraph.getQuads(shapeNode, sh("property"))) {
      let path: PropertyPath | null;
      try {
        path = parsePropertyPath(quad.object, shapesGraph);
      } catch {
        continue;
      }
      if (!path) continue;
      dependencies.push({ path, nested: valueDependenciesOf(quad.object, inner) });
    }

    for (const composed of composedShapes(shapeNode)) {
      dependencies.push(...dependenciesOf(composed, inner));
    }

    return dependencies;
  }

  // Value-level: a property shape's own sh:node/sh:and apply to each value at the end of its path.
  function valueDependenciesOf(
    propertyShape: Term,
    ancestors: Set<string>,
  ): TargetWhereDependency[] {
    return composedShapes(propertyShape).flatMap((composed) => dependenciesOf(composed, ancestors));
  }

  function composedShapes(shapeNode: Term): Term[] {
    return [
      ...shapesGraph
        .getQuads(shapeNode, sh("and"))
        .flatMap((listQuad) => getRdfList(listQuad.object, shapesGraph)),
      ...shapesGraph.getQuads(shapeNode, sh("node")).map((quad) => quad.object),
    ];
  }

  return dedupeDependencies(declarations.flatMap((quad) => dependenciesOf(quad.object, new Set())));
}

function dedupeDependencies(dependencies: TargetWhereDependency[]): TargetWhereDependency[] {
  const seen = new Map<string, TargetWhereDependency>();
  for (const dependency of dependencies) {
    const key = dependencyKey(dependency);
    if (!seen.has(key)) seen.set(key, dependency);
  }
  return [...seen.values()];
}

function dependencyKey(dependency: TargetWhereDependency): string {
  return `${pathKey(dependency.path)}{${dependency.nested.map(dependencyKey).join(",")}}`;
}

function pathKey(path: PropertyPath): string {
  switch (path.type) {
    case "predicate":
      return termKey(path.predicate);
    case "sequence":
    case "alternative":
      return `${path.type}(${path.items.map(pathKey).join(" ")})`;
    case "inverse":
    case "zeroOrMore":
    case "oneOrMore":
    case "zeroOrOne":
      return `${path.type}(${pathKey(path.path)})`;
  }
}

// The path types removePropertyPath actually supports detaching a value through - see its own
// thrown-error boundary for alternative/zeroOrMore/oneOrMore/zeroOrOne (none of those have a
// single, well-defined place to remove a value from).
function isRemovablePath(
  path: PropertyPath,
): path is Extract<PropertyPath, { type: "predicate" | "sequence" | "inverse" }> {
  return path.type === "predicate" || path.type === "sequence" || path.type === "inverse";
}

/**
 * One entry per `focusNode`'s currently-held value that belongs *only* to a `sh:targetWhere`
 * fragment shape (3.1.3.6) that no longer conforms - i.e. data left behind by a fragment that used
 * to attach (see useTargetWhereFragments.tsx) but has since stopped matching, and whose property is
 * no longer reachable through any other currently-effective shape either. Meant to be called right
 * before submit (see modes/edit/index.tsx's handleSubmit) so this stale data actually gets deleted
 * rather than silently resubmitted unchanged - nothing today prunes it (a fragment losing its match
 * just stops rendering those fields; the underlying triples are untouched).
 *
 * A `sh:memberShape` property's own `getObjects()` returns only its rdf:List's head (see
 * MemberShapeList.tsx's own doc comment) - unlinking just that one quad would leave the whole
 * rdf:first/rdf:rest cell chain behind, dangling and unreachable, so such a value is reported as its
 * own `"memberShapeList"` kind instead of a plain `"value"`, letting the caller retire the list's
 * entire skeleton (the same delete-and-rebuild-to-empty helpers/rdfList.ts's rebuildRdfList already
 * uses for every ordinary add/remove/reorder) rather than just unlinking its head.
 *
 * `effectiveNodeShapes` is the caller's current `nodeShapes ∪ shapesWhereTargetingFocusNode(...)` -
 * i.e. exactly what's actually rendering right now - so a path is only ever reported here when
 * nothing currently effective still declares it (including a *different* sh:targetWhere fragment
 * that's still matching, or the real base shape itself).
 *
 * Conservative by design, same as pathsReferencedByTargetWhereShapes: a value also reachable
 * via `readOnlyGraph` (an embedder-marked non-editable/inferred triple) is never included, a path
 * type removePropertyPath itself can't detach through (sh:alternativePath and friends) is skipped,
 * and a property nested inside a fragment's own sh:or/sh:xone ChoiceElement is left alone entirely -
 * not a full dependency solver, just the direct sh:property (and sh:and/sh:node-composed) case. A
 * memberShape list's own members (if object-shaped, via sh:node) keep the same limitation as any
 * other blank-node value elsewhere in the app: only the list skeleton is retired, never a member's
 * own subgraph.
 */
export type OrphanedTargetWhereEntry =
  | { kind: "value"; path: PropertyPath; value: Term }
  | { kind: "memberShapeList"; path: PropertyPath; head: Term };

export async function orphanedTargetWhereObjects(
  focusNode: Quad_Subject,
  shapesGraph: RdfStore,
  dataGraph: RdfStore,
  effectiveNodeShapes: Term[],
  readOnlyGraph?: RdfStore,
  // The shapes whose sh:deactivated node expression currently holds (resolution/deactivation.ts's
  // deactivatedShapesForFocusNode): their fields have stopped rendering just like an unmatched
  // fragment's, so the values only they declared are reported the same way.
  deactivatedShapes: Term[] = [],
): Promise<OrphanedTargetWhereEntry[]> {
  const declarations = shapesGraph.getQuads(null, sh("targetWhere"));
  if (declarations.length === 0 && deactivatedShapes.length === 0) return [];

  const allFragmentShapes = dedupeTerms(declarations.map((quad) => quad.subject));
  const effectiveKeys = new Set(effectiveNodeShapes.map(termKey));
  const deactivatedKeys = new Set(deactivatedShapes.map(termKey));
  const inactiveFragmentShapes = dedupeTerms([
    ...allFragmentShapes.filter((shape) => !effectiveKeys.has(termKey(shape))),
    ...deactivatedShapes,
  ]);
  if (inactiveFragmentShapes.length === 0) return [];

  // Works on shapeComposition.ts's shapes-only walk/grouping (the same rules childrenForShape
  // applies) rather than on PropertyUIElements, so this module doesn't import the structure
  // element classes - which import resolution/label.ts, which imports this module.
  const activePaths = new Set(
    groupShapesByPath(
      shapesGraph,
      walkShapeComposition(
        shapesGraph,
        effectiveNodeShapes.filter((shape) => !deactivatedKeys.has(termKey(shape))),
        deactivatedKeys,
      ).propertyShapes,
    ).keys(),
  );

  const orphaned: OrphanedTargetWhereEntry[] = [];
  for (const fragmentShape of inactiveFragmentShapes) {
    const { propertyShapes } = walkShapeComposition(shapesGraph, [fragmentShape]);
    for (const group of groupShapesByPath(shapesGraph, propertyShapes)) {
      const [sparqlPath, { path: authoredPath, shapes }] = group;
      // A SHACL 1.0 list path holds its list where a sh:memberShape property on it would.
      const listPath = shapes.some(
        (shape) => shapesGraph.getQuads(shape, st("memberShape")).length > 0,
      )
        ? listHeadPath(authoredPath)
        : undefined;
      const path = listPath ?? authoredPath;
      if (activePaths.has(sparqlPath) || activePaths.has(toSparql(path)) || !isRemovablePath(path))
        continue;

      const isMemberShapeList =
        listPath !== undefined ||
        shapes.some((shape) => shapesGraph.getQuads(shape, sh("memberShape")).length > 0);
      for (const value of walkPropertyPath(path, focusNode, dataGraph)) {
        if (
          readOnlyGraph &&
          walkPropertyPath(path, focusNode, readOnlyGraph).some((term) => term.equals(value))
        )
          continue;
        orphaned.push(
          isMemberShapeList
            ? { kind: "memberShapeList", path, head: value }
            : { kind: "value", path, value },
        );
      }
    }
  }
  return orphaned;
}

/**
 * Every "root" shape in `shapesGraph` - every shape declaring an explicit target (3.1.3.1/.2/.4/.5)
 * plus every implicit class-shape (3.1.3.3: a node that's both a shape and a class, or typed
 * sh:ShapeClass) - regardless of whether any actual data conforms to it yet. Facet mode's entry
 * point (unlike edit/view, which always start from one known focusNode) has no focus node to
 * discover shapes *from* - it instead needs every shape a dataset COULD be filtered by, found by
 * walking the whole shapes graph once up front. Deliberately excludes 3.1.3.7 (sh:shape, declared
 * per data-graph node) - that describes one existing node's own shape, not a standalone "kind of
 * thing" worth offering as a facetable root.
 */
export function facetableRootShapes(shapesGraph: RdfStore): Quad_Subject[] {
  const explicitTargetShapes = [
    ...shapesGraph.getQuads(null, sh("targetClass")).map((quad) => quad.subject),
    ...shapesGraph.getQuads(null, sh("targetNode")).map((quad) => quad.subject),
    ...shapesGraph.getQuads(null, sh("targetSubjectsOf")).map((quad) => quad.subject),
    ...shapesGraph.getQuads(null, sh("targetObjectsOf")).map((quad) => quad.subject),
  ];

  const implicitClassShapes = shapesGraph
    .getQuads(null, rdf("type"), rdfs("Class"))
    .map((quad) => quad.subject)
    .filter(
      (node) =>
        shapesGraph.getQuads(node, rdf("type"), sh("NodeShape")).length > 0 ||
        shapesGraph.getQuads(node, rdf("type"), sh("PropertyShape")).length > 0,
    );

  const shapeClasses = shapesGraph
    .getQuads(null, rdf("type"), sh("ShapeClass"))
    .map((quad) => quad.subject);

  return dedupeTerms([
    ...explicitTargetShapes,
    ...implicitClassShapes,
    ...shapeClasses,
  ]) as Quad_Subject[];
}
