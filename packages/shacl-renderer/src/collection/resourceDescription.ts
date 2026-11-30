import type { Literal, NamedNode, Quad_Subject, Term } from "@rdfjs/types";
import type { RdfStore } from "rdf-stores";
import { bestByLanguage } from "@/helpers/bestByLanguage.ts";
import { localName } from "@/helpers/localName.ts";
import { sh, shui, st } from "@/helpers/namespaces.ts";
import type { BCP47, LanguageRange } from "@/types/BCP47.ts";
import {
  asIconIri,
  effectiveLabelPredicates,
  resourceColor,
  termLabel,
} from "@/resolution/label.ts";
import {
  isUnsetPathNode,
  parsePathNode,
  parsePropertyPath,
  type PropertyPath,
} from "@/structure/paths/parsePropertyPath.ts";
import { walkPropertyPath } from "@/structure/paths/walkPropertyPath.ts";

/**
 * How the calendar (calendar mode, st:CalendarViewer) shows one resource of the collection: by the property roles of the node shapes it is a target of - its shui:LabelRole
 * values as its title, its shui:IconRole icon or shui:DepictionRole image in front of it, and its
 * shui:ClassificationRole values as chips beside it, the way the viewers show a value by the same
 * roles. Pure: no React.
 */

export type ResourceRoles = {
  // The shui:LabelRole paths, by their property shape's sh:order: each gives a part of the title.
  // Without any, the configured label predicates (rdfs:label), of which the first with a value is
  // the title.
  labels: PropertyPath[];
  labelsAreRoles: boolean;
  // shui:IconRole paths, and the sh:defaultValue icons of those property shapes - an icon is
  // usually one for the whole class (see resolution/label.ts's valueNodeIcon).
  icons: PropertyPath[];
  defaultIcons: Term[];
  depictions: PropertyPath[];
  classifications: PropertyPath[];
  // st:href on a label property shape: where the resource links to instead of itself - it shows
  // as its label, so it links the way the label would (see structure/href.ts).
  hrefs: PropertyPath[];
};

export type ResourceClassification = { term: Term; label: string; color?: string };

export type ResourceDescription = {
  title: string;
  icon?: string;
  depiction?: string;
  classifications: ResourceClassification[];
  // From st:href; without it the resource links to itself.
  href?: string;
};

const shapeOrder = (shape: Term, shapesGraph: RdfStore) => {
  const parsed = parseFloat(shapesGraph.getQuads(shape, sh("order"))[0]?.object.value ?? "");
  return Number.isNaN(parsed) ? 0 : parsed;
};

/** The property shapes of `nodeShapes` with `role`, by their sh:order. */
export function propertyShapesWithRole(
  nodeShapes: Term[],
  shapesGraph: RdfStore,
  role: NamedNode,
): Quad_Subject[] {
  return nodeShapes
    .flatMap((nodeShape) => shapesGraph.getQuads(nodeShape, sh("property")))
    .map((quad) => quad.object as Quad_Subject)
    .filter((property) => shapesGraph.getQuads(property, shui("propertyRole"), role).length > 0)
    .sort((a, b) => shapeOrder(a, shapesGraph) - shapeOrder(b, shapesGraph));
}

export function rolePaths(
  nodeShapes: Term[],
  shapesGraph: RdfStore,
  role: NamedNode,
): { property: Quad_Subject; path: PropertyPath }[] {
  return propertyShapesWithRole(nodeShapes, shapesGraph, role).flatMap((property) => {
    const path = parsePropertyPath(property, shapesGraph);
    return path ? [{ property, path }] : [];
  });
}

/** The roles `nodeShapes`' property shapes show a resource by. */
export function resourceRoles(nodeShapes: Term[], shapesGraph: RdfStore): ResourceRoles {
  const withRole = (role: NamedNode) => rolePaths(nodeShapes, shapesGraph, role);
  const labelProperties = withRole(shui("LabelRole"));
  const icons = withRole(shui("IconRole"));
  return {
    labels:
      labelProperties.length > 0
        ? labelProperties.map(({ path }) => path)
        : effectiveLabelPredicates(shapesGraph, "term"),
    labelsAreRoles: labelProperties.length > 0,
    icons: icons.map(({ path }) => path),
    defaultIcons: icons.flatMap(({ property }) =>
      shapesGraph.getQuads(property, sh("defaultValue")).map((quad) => quad.object),
    ),
    depictions: withRole(shui("DepictionRole")).map(({ path }) => path),
    classifications: withRole(shui("ClassificationRole")).map(({ path }) => path),
    hrefs: labelProperties.flatMap(({ property }) =>
      shapesGraph
        .getQuads(property, st("href"))
        .map((quad) => quad.object)
        .filter((node) => node.termType !== "Literal" && !isUnsetPathNode(node, shapesGraph))
        .map((node) => parsePathNode(node, shapesGraph)),
    ),
  };
}

const bestLiteral = (values: Term[], languages: string[]) => {
  const literals = values.filter((value): value is Literal => value.termType === "Literal");
  return bestByLanguage(literals, languages as LanguageRange[]) ?? literals[0];
};

/**
 * A resource's title: its shui:LabelRole values in the best language, joined by a space in the
 * order of their property shapes - "Ada Lovelace" from a first and a last name, as valueNodeLabel
 * joins them. Without label roles the first label predicate with a value; else its IRI's last part.
 */
export function resourceTitle(
  resource: Term,
  roles: Pick<ResourceRoles, "labels" | "labelsAreRoles">,
  dataGraph: RdfStore,
  languages: string[],
): string {
  const parts = roles.labels.map(
    (path) => bestLiteral(walkPropertyPath(path, resource, dataGraph), languages)?.value,
  );
  const title = roles.labelsAreRoles
    ? parts.filter(Boolean).join(" ")
    : parts.find((part) => part !== undefined);
  return title || (localName(resource) ?? resource.value);
}

/** How a resource shows in a collection, by `roles` - the same roles the viewers show it by. */
export function describeResource(
  resource: Term,
  roles: ResourceRoles,
  dataGraph: RdfStore,
  shapesGraph: RdfStore,
  languages: string[],
): ResourceDescription {
  const walk = (paths: PropertyPath[]) =>
    paths.flatMap((path) => walkPropertyPath(path, resource, dataGraph));

  const icon = [...walk(roles.icons), ...roles.defaultIcons]
    .map(asIconIri)
    .find((iri) => iri !== undefined)?.value;
  const depiction = walk(roles.depictions).find((value) => value.termType === "NamedNode")?.value;

  // Literal classifications are translations of one another (one chip, in the best language)
  // unless they are in no language at all, such as tags: then each is a chip. Every resource is a
  // chip of its own, labelled and colored by its own shapes.
  const values = walk(roles.classifications);
  const literals = values.filter((value): value is Literal => value.termType === "Literal");
  const plain = literals.filter((literal) => !literal.language);
  const translated = bestByLanguage(
    literals.filter((literal) => literal.language),
    languages as LanguageRange[],
  );
  const resources = values.filter(
    (value, index) =>
      value.termType !== "Literal" && values.findIndex((other) => other.equals(value)) === index,
  );
  const classifications: ResourceClassification[] = [
    ...(translated ? [translated] : []),
    ...plain.filter(
      (literal, index) => plain.findIndex((other) => other.value === literal.value) === index,
    ),
  ]
    .map((literal): ResourceClassification => ({ term: literal, label: literal.value }))
    .concat(
      resources.map((term) => ({
        term,
        label:
          termLabel({ term, shapesGraph, dataGraph, languages: languages as BCP47[] }) ??
          localName(term) ??
          term.value,
        color: resourceColor(term, dataGraph, shapesGraph),
      })),
    );

  const href = walk(roles.hrefs).find((value) => value.termType !== "BlankNode")?.value;

  return {
    title: resourceTitle(resource, roles, dataGraph, languages),
    icon,
    depiction,
    classifications,
    href,
  };
}
