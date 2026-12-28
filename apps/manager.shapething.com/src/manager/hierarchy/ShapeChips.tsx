import type { NamedNode } from "@rdfjs/types";
import { useLocalization } from "@fluent/react";
import {
  prefixedIri,
  rdf,
  resolveFocusNodeAndNodeShapePairs,
  sh,
  termLabel,
} from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { use } from "react";
import { Link } from "react-router";
import { GraphLinkContext, type GraphLink } from "../app/graphLink.ts";
import { placementOf } from "../app/navigation/navigation.ts";
import { subjectPath } from "../app/paths.ts";
import { isModelClass, TypeMark } from "../app/SubjectHeading.tsx";
import { LanguagesContext } from "../app/termLabel.ts";
import { vocabularyClass } from "../app/vocabulary.ts";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { iriToSegment } from "../data-model/prefixes.ts";
import type { Resource } from "../data-model/rdf.ts";
import { termToSegment } from "../data-model/segments.ts";
import { vocabulariesOf } from "../data-model/vocabularies.ts";
import { hostGraphLink } from "../owl/classLink.ts";

// The node shapes a resource is shown through: the ones the renderer resolves for it in view mode. Not
// a blank node, which has no page to link to.
export function shapesOf(term: Resource, dataGraph: RdfStore, shapesGraph: RdfStore): NamedNode[] {
  return resolveFocusNodeAndNodeShapePairs({ shapesGraph, dataGraph, focusNode: term })
    .map(({ nodeShape }) => nodeShape)
    .filter((shape): shape is NamedNode => shape.termType === "NamedNode");
}

// The graphs that declare a shape, by what the loaded shapes graphs say.
const declaredIn = (shapesGraph: RdfStore, shape: NamedNode): NamedNode[] =>
  shapesGraph
    .getQuads(shape, rdf("type"), sh("NodeShape"))
    .map(({ graph }) => graph)
    .filter((graph): graph is NamedNode => graph.termType === "NamedNode");

// The shape's page in another graph of the host's: the one that declares it or, when the host has no
// such graph, the data graph's shapes graph that imports it. The segment is the whole IRI, as in
// otherGraphLink.
function shapeLink(
  { store, dataModelIRI }: DataModel,
  shape: NamedNode,
  graphs: NamedNode[],
  graphLink: GraphLink,
  title: string,
) {
  const segment = iriToSegment(shape.value, {});
  for (const graph of graphs) {
    const page = subjectPath("managed", "shape", segment);
    const link = hostGraphLink(graph.value, graphLink, title, page);
    if (link) return link;
  }
  for (const { object } of store.getQuads(dataModelIRI, sh("shapesGraph"))) {
    const page = subjectPath("imported", "shape", segment);
    const link = hostGraphLink(object.value, graphLink, title, page);
    if (link) return link;
  }
  return undefined;
}

// The shapes a resource is shown and edited through, as chips after its classes in the heading, each
// linking to the shape's page: here when the open graph has the shape itself, else in its own graph.
// Of several only the first shows, with how many more there are, and all of them in a tooltip
// (layout.css).
export function ShapeChips({
  term,
  shapes,
  shapesGraph,
}: {
  term: Resource;
  shapes: NamedNode[];
  shapesGraph: RdfStore;
}) {
  const dataModel = useDataModel();
  const graphLink = use(GraphLinkContext);
  const languages = use(LanguagesContext);
  const { l10n } = useLocalization();
  const labelOf = (term: NamedNode) =>
    termLabel({ term, shapesGraph, languages }) ??
    prefixedIri(term, dataModel.prefixes) ??
    term.value;
  // Beside a class, which often has the same name, it says that it is the shape.
  const besideClass = dataModel.store
    .getQuads(term, rdf("type"))
    .some(({ object }) => isModelClass(object as Resource));
  const className = vocabularyClass("st-chip", "shacl");

  // Its prefixed name, or without a prefix only the end of its IRI.
  const shortIri = (shape: NamedNode) => {
    const prefixed = prefixedIri(shape, dataModel.prefixes);
    return prefixed && prefixed !== shape.value
      ? prefixed
      : (shape.value.match(/[^#/]+$/)?.[0] ?? shape.value);
  };

  const chipOf = (shape: NamedNode, hasTooltip: boolean) => {
    const label = labelOf(shape);
    const graphs = declaredIn(shapesGraph, shape);
    const title = graphs[0]
      ? l10n.getString("described-by-shape-in", { shape: label, graph: labelOf(graphs[0]) })
      : l10n.getString("described-by-shape", { shape: label });
    const content = (
      <>
        <TypeMark type={sh("NodeShape")} />
        {besideClass ? l10n.getString("chip-shapes", { label }) : label}
      </>
    );
    const isOwn =
      vocabulariesOf(dataModel).shacl &&
      dataModel.store.countQuads(shape, rdf("type"), sh("NodeShape"), null) > 0;
    const link =
      !isOwn && graphLink ? shapeLink(dataModel, shape, graphs, graphLink, title) : undefined;
    return isOwn ? (
      <Link
        to={subjectPath(
          placementOf(dataModel, shape).origin ?? "managed",
          "shape",
          termToSegment(shape, dataModel),
        )}
        className={className}
        title={hasTooltip ? undefined : title}
      >
        {content}
      </Link>
    ) : link ? (
      <a {...link} className={className} title={hasTooltip ? undefined : link.title}>
        {content}
      </a>
    ) : (
      <span className={className} title={hasTooltip ? undefined : title}>
        {content}
      </span>
    );
  };

  const [first] = shapes;
  if (!first) return null;
  if (shapes.length === 1) return <li>{chipOf(first, false)}</li>;
  return (
    <li className="st-shape-chips">
      {chipOf(first, true)}
      <button
        type="button"
        className={className}
        aria-label={l10n.getString("all-shapes", { count: shapes.length })}
      >
        +{shapes.length - 1}
      </button>
      <div className="st-shape-chips__tooltip">
        <ul>
          {shapes.map((shape) => (
            <li key={shape.value}>
              {chipOf(shape, false)}
              {/* Tells shapes with the same name apart. */}
              <code className="st-shape-chips__iri" title={shape.value}>
                {shortIri(shape)}
              </code>
            </li>
          ))}
        </ul>
      </div>
    </li>
  );
}
