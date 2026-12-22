import type { Quad_Subject, Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { sparqlFilterForBucket, type ColorBucket } from "@/helpers/colorBuckets.ts";
import { geof, rdf, rdfs, sh, st } from "@/helpers/namespaces.ts";
import { escapeSparqlLiteral, termToSparql } from "@/helpers/sparqlLiteral.ts";
import { expandListOrTerm } from "@/helpers/expandListOrTerm.ts";
import { descendantClasses } from "@/resolution/targets.ts";
import { schemeNarrowerPath } from "@/structure/conceptSchemeHierarchy.ts";
import { parsePropertyPath, type PropertyPath } from "@/structure/paths/parsePropertyPath.ts";
import { toSparql } from "@/structure/paths/toSparql.ts";
import {
  classClosure,
  filterConstraintNodes,
  readFilterConstraint,
  hasFilterConstraint,
  type FilterShape,
} from "@/facets/filterShape.ts";

/**
 * Compiles facet mode's two inputs - which root shapes are active (their SHACL targets) and the
 * generated filter shape (facets/filterShape.ts) - into SPARQL graph patterns over `?this`, so
 * every facet question (option values, counts, range bounds, matching instances) is one query
 * through Comunica, against either the local dataGraph or a remote SPARQL endpoint
 * (Environment.dataEndpoint). See facets/facetQueries.ts for the queries built on top.
 *
 * Nothing here ever enumerates instances - that's the point: an endpoint can hold far more than
 * could ever be pulled into the browser, so "which instances" stays a pattern the endpoint
 * evaluates, never a list.
 */

export type CompileOptions = {
  // The graph(s) whose rdfs:subClassOf triples decide a class target's/class pick's subclass
  // closure. The taxonomy normally lives in the shapes graph; the local dataGraph is searched too
  // when it's the query source (mirroring resolution/targets.ts's descendantClasses), an endpoint's
  // own ontology isn't (it's inlined as a VALUES list, not walked with rdfs:subClassOf*).
  classGraphs: RdfStore[];
  // The local data the patterns will run on, when they run on a local store: a text constraint
  // (sh:pattern) on a path of predicates is then matched here, in JavaScript, and compiled to the
  // instances it matches (VALUES ?this). Comunica spends most of a second filtering a few tens of
  // thousands of literals, for each query the filter is part of; this takes milliseconds.
  localStore?: RdfStore;
};

/**
 * The union of every target (SHACL 3.1.3) of `rootShapes`, as a pattern binding `?this` - the
 * query-side counterpart of resolution/targets.ts's targetsOfShape. sh:targetWhere is out of scope
 * there and here alike. A shape with no usable target contributes nothing; no targets at all
 * compiles to a pattern matching nothing.
 */
export function compileTargets(
  rootShapes: Quad_Subject[],
  shapesGraph: RdfStore,
  options: CompileOptions,
): string {
  const branches: string[] = [];

  const classBranch = (classTerm: Term) => {
    const classes = descendantClasses(classTerm, options.classGraphs)
      .map(termToSparql)
      .filter((value): value is string => value !== undefined);
    if (classes.length === 1) branches.push(`?this a ${classes[0]} .`);
    else if (classes.length > 1)
      branches.push(`?this a ?thisType . VALUES ?thisType { ${classes.join(" ")} }`);
  };

  for (const shape of rootShapes) {
    const nodes = shapesGraph
      .getQuads(shape, sh("targetNode"))
      .map((quad) => termToSparql(quad.object))
      .filter((value): value is string => value !== undefined);
    if (nodes.length > 0) branches.push(`VALUES ?this { ${nodes.join(" ")} }`);

    for (const quad of shapesGraph.getQuads(shape, sh("targetClass"))) classBranch(quad.object);

    const isShapeClass = shapesGraph.getQuads(shape, rdf("type"), sh("ShapeClass")).length > 0;
    const isExplicitShapeAndClass =
      (shapesGraph.getQuads(shape, rdf("type"), sh("NodeShape")).length > 0 ||
        shapesGraph.getQuads(shape, rdf("type"), sh("PropertyShape")).length > 0) &&
      shapesGraph.getQuads(shape, rdf("type"), rdfs("Class")).length > 0;
    if (isShapeClass || isExplicitShapeAndClass) classBranch(shape);

    for (const quad of shapesGraph.getQuads(shape, sh("targetSubjectsOf"))) {
      if (quad.object.termType === "NamedNode") branches.push(`?this <${quad.object.value}> [] .`);
    }
    for (const quad of shapesGraph.getQuads(shape, sh("targetObjectsOf"))) {
      if (quad.object.termType === "NamedNode") branches.push(`[] <${quad.object.value}> ?this .`);
    }
    if (shape.termType === "NamedNode")
      branches.push(`?this <${sh("shape").value}> <${shape.value}> .`);
  }

  const unique = [...new Set(branches)];
  if (unique.length === 0) return "FILTER(false)";
  if (unique.length === 1) return unique[0];
  return unique.map((branch) => `{ ${branch} }`).join(" UNION ");
}

/**
 * Every constraint currently on `filterShape` except the one(s) on `excludePath` (a toSparql()
 * path string - typically the asking facet's own, so multi-selecting inside one facet doesn't
 * shrink its own sibling options' counts), joined into one pattern that narrows `?this`. Empty
 * string when nothing applies.
 *
 * Besides its sh:property constraints, the root may have an sh:in of its own: `?this` itself must
 * be one of those - e.g. the resources an embedder's own full-text search found. The facets never
 * write one.
 */
export function compileFilter(
  filterShape: FilterShape,
  options: CompileOptions & { excludePath?: string },
): string {
  const { store, rootNode } = filterShape;
  const rootIn = store.getQuads(rootNode, sh("in"));
  const members = rootIn
    .flatMap((quad) => expandListOrTerm(quad.object, store))
    .map(termToSparql)
    .filter((term): term is string => term !== undefined);
  const rootPattern =
    rootIn.length === 0
      ? []
      : [members.length > 0 ? `FILTER(?this IN (${members.join(", ")}))` : "FILTER(false)"];
  const constraintPatterns = filterConstraintNodes(filterShape).flatMap((node, index) => {
    const path = parsePropertyPath(node, store);
    if (!path) return [];
    const pathSparql = toSparql(path);
    if (options.excludePath !== undefined && pathSparql === options.excludePath) return [];
    const pattern = compileConstraint(
      filterShape,
      node,
      path,
      pathSparql,
      `filter${index}`,
      options,
    );
    return pattern ? [pattern] : [];
  });
  return [...rootPattern, ...constraintPatterns].join("\n");
}

/**
 * One sh:property constraint node as a pattern over `?this`: "some value on this path satisfies
 * every one of the node's constraints" - the same meaning the node's sh:qualifiedValueShape/
 * sh:qualifiedMinCount 1 has as SHACL (see FilterShape). `prefix` keeps each constraint's own
 * variables from colliding with any other part of the enclosing query.
 */
function compileConstraint(
  filterShape: FilterShape,
  node: Quad_Subject,
  path: PropertyPath,
  pathSparql: string,
  prefix: string,
  options: CompileOptions,
): string | undefined {
  const value = `?${prefix}Value`;
  const read = (predicate: Parameters<typeof readFilterConstraint>[2]) =>
    readFilterConstraint(filterShape, node, predicate);
  const conditions: string[] = [];
  const extraPatterns: string[] = [];

  // A VALUES block rather than FILTER(IN): Comunica then starts from the chosen values and walks
  // the path back to ?this, rather than walking every instance's values.
  if (hasFilterConstraint(filterShape, node, sh("in"))) {
    const members = read(sh("in"))
      .map(termToSparql)
      .filter((term): term is string => term !== undefined);
    extraPatterns.push(
      members.length > 0 ? `VALUES ${value} { ${members.join(" ")} }` : "FILTER(false)",
    );
  }

  const pattern = read(sh("pattern"))[0];
  if (pattern) {
    const flags = read(sh("flags"))[0];
    conditions.push(
      `REGEX(STR(${value}), "${escapeSparqlLiteral(pattern.value)}"${
        flags ? `, "${escapeSparqlLiteral(flags.value)}"` : ""
      })`,
    );
  }

  for (const [predicate, operator] of [
    [sh("minInclusive"), ">="],
    [sh("maxInclusive"), "<="],
    [sh("minExclusive"), ">"],
    [sh("maxExclusive"), "<"],
  ] as const) {
    const bound = read(predicate)[0];
    const boundSparql = bound && termToSparql(bound);
    if (boundSparql) conditions.push(`${value} ${operator} ${boundSparql}`);
  }

  const classIn = read(st("classIn"));
  if (classIn.length > 0 || hasFilterConstraint(filterShape, node, st("classIn"))) {
    const allowed = [
      ...new Set(options.classGraphs.flatMap((graph) => classClosure(classIn, graph))),
    ];
    extraPatterns.push(
      allowed.length > 0
        ? `VALUES ${value} { ${allowed.map((iri) => `<${iri}>`).join(" ")} }`
        : "FILTER(false)",
    );
  }

  // st:ConceptSchemeFacet's scheme pick: the value matches a chosen scheme or any narrower one,
  // derived at query time from the schemes' concepts' skos:broadMatch/skos:narrowMatch (see
  // schemeNarrowerPath) - a property path rather than classIn's own baked VALUES list, since the
  // mapping links live in the data graph being queried (local or remote), not the shapesGraph. The
  // `*` includes the chosen scheme itself.
  const schemeIn = read(st("schemeIn"));
  if (schemeIn.length > 0 || hasFilterConstraint(filterShape, node, st("schemeIn"))) {
    const picked = schemeIn.map(termToSparql).filter((term): term is string => term !== undefined);
    extraPatterns.push(
      picked.length > 0
        ? `VALUES ?${prefix}SchemePicked { ${picked.join(" ")} } ?${prefix}SchemePicked ${schemeNarrowerPath}* ${value}`
        : "FILTER(false)",
    );
  }

  const bucket = read(st("colorBucket"))[0];
  if (bucket) {
    extraPatterns.push(
      `${value} <${st("hue").value}> ?${prefix}hue ; <${st("saturation").value}> ?${prefix}sat ; <${st("lightness").value}> ?${prefix}light .`,
    );
    conditions.push(
      prefixBucketVariables(sparqlFilterForBucket(bucket.value as ColorBucket), prefix),
    );
  }

  const area = read(st("withinArea"))[0];
  const areaSparql = area && termToSparql(area);
  if (areaSparql) conditions.push(`<${geof("sfWithin").value}>(${value}, ${areaSparql})`);

  const countPattern = compileValueCount(
    read(sh("minCount"))[0],
    read(sh("maxCount"))[0],
    pathSparql,
    prefix,
  );

  // Everything about the instance as a whole, rather than about one matching value.
  const instancePattern =
    [countPattern, compileExcludedValues(read(sh("not")), pathSparql, prefix)]
      .filter(Boolean)
      .join("\n") || undefined;

  if (conditions.length === 0 && extraPatterns.length === 0) return instancePattern;

  // Only a text pattern, on local data: matched here (see CompileOptions.localStore).
  if (options.localStore && pattern && conditions.length === 1 && extraPatterns.length === 0) {
    const matching = textMatches(
      path,
      options.localStore,
      pattern.value,
      read(sh("flags"))[0]?.value ?? "",
    );
    if (matching) {
      const values =
        matching.length > 0 ? `VALUES ?this { ${matching.join(" ")} }` : "FILTER(false)";
      return instancePattern ? `${values}\n${instancePattern}` : values;
    }
  }

  const body = [
    `?this ${pathSparql} ${value} .`,
    ...extraPatterns,
    ...(conditions.length > 0 ? [`FILTER(${conditions.map((c) => `(${c})`).join(" && ")})`] : []),
  ].join(" ");

  // A plain join, not FILTER EXISTS: Comunica evaluates an EXISTS once per candidate, which on a
  // few thousand instances takes seconds where the join takes milliseconds (and it evaluates one
  // containing an extension function, geof:sfWithin, against the wrong outer binding). The join can
  // repeat ?this once per matching value, which every query built on these patterns absorbs
  // (COUNT(DISTINCT ?this), SELECT DISTINCT ?this, MIN/MAX).
  const valuePattern = `{ ${body} }`;
  return instancePattern ? `${valuePattern}\n${instancePattern}` : valuePattern;
}

/**
 * st:BlacklistFacet's sh:not: the instances with any of `excluded` on the path are taken out, one
 * without any value on it stays. MINUS rather than FILTER NOT EXISTS, which Comunica evaluates once
 * per candidate (see compileConstraint). Needs ?this bound by what comes before it, as
 * compileValueCount does.
 */
function compileExcludedValues(
  excluded: Term[],
  pathSparql: string,
  prefix: string,
): string | undefined {
  const members = excluded.map(termToSparql).filter((term): term is string => term !== undefined);
  if (members.length === 0) return undefined;
  const value = `?${prefix}Excluded`;
  return `MINUS { ?this ${pathSparql} ${value} . VALUES ${value} { ${members.join(" ")} } }`;
}

/**
 * st:CountFacet's sh:minCount/sh:maxCount - unlike every value-level constraint above ("some value
 * matches"), these are about how many values `?this` holds on the path, so they sit directly on
 * the sh:property node with their plain SHACL meaning. Counted per instance by a grouped subquery
 * left-joined onto `?this` - which must already be bound by then (see matchingInstancesQuery) - so
 * an instance with no value at all counts as 0 rather than dropping out.
 */
function compileValueCount(
  minCount: Term | undefined,
  maxCount: Term | undefined,
  pathSparql: string,
  prefix: string,
): string | undefined {
  const count = `COALESCE(?${prefix}Count, 0)`;
  const conditions: string[] = [];
  const min = minCount ? parseInt(minCount.value, 10) : Number.NaN;
  const max = maxCount ? parseInt(maxCount.value, 10) : Number.NaN;
  if (!Number.isNaN(min)) conditions.push(`${count} >= ${min}`);
  if (!Number.isNaN(max)) conditions.push(`${count} <= ${max}`);
  if (conditions.length === 0) return undefined;

  const value = `?${prefix}CountValue`;
  return [
    `OPTIONAL { { SELECT ?this (COUNT(DISTINCT ${value}) AS ?${prefix}Count) WHERE { ?this ${pathSparql} ${value} . } GROUP BY ?this } }`,
    `FILTER(${conditions.join(" && ")})`,
  ].join(" ");
}

// sparqlFilterForBucket speaks in fixed ?hue/?sat/?light variables - renamed per constraint so two
// color constraints (or a color facet's own bucket query) never correlate through a shared name.
export function prefixBucketVariables(filter: string, prefix: string): string {
  return filter.replace(/\?(hue|sat|light)\b/g, `?${prefix}$1`);
}

/**
 * The instances with a literal on `path` that `pattern` (with SPARQL REGEX `flags`) matches, as
 * SPARQL terms, read straight from `store` - for a path of predicates and alternatives of them;
 * undefined for any other path, a pattern JavaScript can't run the same way, or a blank node among
 * the matches (it has no SPARQL term to name it by), which leave the constraint to SPARQL.
 */
function textMatches(
  path: PropertyPath,
  store: RdfStore,
  pattern: string,
  flags: string,
): string[] | undefined {
  if (/[^ims]/.test(flags)) return undefined;
  let regex: RegExp;
  try {
    regex = new RegExp(pattern, flags);
  } catch {
    return undefined;
  }
  const predicates: Term[] = [];
  const collect = (part: PropertyPath): boolean => {
    if (part.type === "predicate") return predicates.push(part.predicate) > 0;
    return part.type === "alternative" && part.items.every(collect);
  };
  if (!collect(path)) return undefined;
  const matching = new Set<string>();
  for (const predicate of predicates) {
    for (const { subject, object } of store.readQuads(null, predicate, null, null)) {
      if (object.termType !== "Literal" || !regex.test(object.value)) continue;
      const term = termToSparql(subject);
      if (term === undefined) return undefined;
      matching.add(term);
    }
  }
  return [...matching];
}
