import { Localized } from "@fluent/react";
import type { ReactLocalization } from "@fluent/react";
import { useLocalization } from "@fluent/react";
import type { Quad, Term } from "@rdfjs/types";
import { owl, prefixedIri, rdf, rdfs, sh } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { use, type ReactNode } from "react";
import { Link } from "react-router";
import { topicOf } from "../about/topics.ts";
import { isDeprecated } from "../data-model/deprecated.ts";
import { DataModelContext, useDataModel } from "../data-model/dataModelContext.ts";
import { dcatDataset, visualisationGraph } from "../data-model/graphRoles.ts";
import { st } from "../hierarchy/roles.ts";
import { isDeactivated } from "../data-model/editGraphs.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { termKey, type Resource } from "../data-model/rdf.ts";
import { graphIcon } from "../data-model/graphIcon.ts";
import { GraphIcon } from "./GraphIcon.tsx";
import { graphKindMessage } from "./graphTypes.ts";
import { ActionsMenu } from "./ActionsMenu.tsx";
import { CopyButton } from "./CopyButton.tsx";
import { CreateShapeButton } from "./edit/CreateShapeButton.tsx";
import { DeactivateButton } from "./edit/DeactivateButton.tsx";
import { DescribedByChip, type Detail } from "./DescribedByChip.tsx";
import { DeleteButton } from "./edit/DeleteButton.tsx";
import { EditButton, EditLink } from "./edit/EditButton.tsx";
import { RenameButton } from "./edit/RenameButton.tsx";
import { SpecialiseButton } from "./edit/SpecialiseButton.tsx";
import { useClassLink } from "../owl/classLink.ts";
import { PreviewButton, ShapePreviewButton } from "../owl/PreviewButton.tsx";
import { markOf as prefixMarkOf, placementOf, prefixedName } from "./navigation/navigation.ts";
import { PrefixChip } from "./PrefixChip.tsx";
import { ProblemShield } from "./ProblemShield.tsx";
import { aboutLink, useOrigin } from "./paths.ts";
import type { ShapeSource } from "./rendererProps.ts";
import { TurtleButton, type TurtleScope } from "./TurtleButton.tsx";
import { termTitle, useBestByLanguage, useTermLabel } from "./termLabel.ts";
import { vocabularyClass, vocabularyOf } from "./vocabulary.ts";

export type HeadingFallbacks = {
  // The chip of a node without an rdf:type: a class, or the message id of a word such as the
  // route's title.
  type?: Resource | string;
  // The label of a node without any, e.g. a SPARQL constraint's sh:message.
  label?: (
    term: Resource,
    store: RdfStore,
    bestByLanguage: (values: Term[]) => Term | undefined,
    l10n: ReactLocalization,
  ) => string | undefined;
};

// What the heading offers for its node, each where it applies: editing a managed node through a
// shape (its dialog's route is `at`/edit, relative to the heading's route), deleting a managed
// node, and disabling or enabling an imported shape, constraint or rule.
export type HeadingActions = {
  edit?: { shapes: ShapeSource; at?: string; startingQuads?: Quad[] };
  delete?: boolean;
  deactivate?: boolean;
  // An example instance generated from shapes: for a class, from all the shapes that apply to it;
  // for a shape, from that shape only.
  preview?: "class" | "shape";
  // An imported shape can be replaced by an editable copy in the data model.
  specialise?: boolean;
  // A class can get a node shape in the data model that targets it.
  createShape?: boolean;
  // The Turtle button's scope: the node by default, or the data model's whole own graph.
  turtle?: TurtleScope;
};

// The mark a type is shown with: a circle for a class or property (knowledge), half of one for a
// restriction and one around a dot for an individual, a square for a shape, a check for a SPARQL
// constraint, an arrow for a rule, the group mark for a property group, a triangle for a data graph, a diamond for the
// dataset's metadata, bars for saved queries, with a mark for its folders and its queries. It says which
// perspective a page is in, as the sidebar's rows do.
type Mark =
  | "class"
  | "restriction"
  | "individual"
  | "shape"
  | "constraint"
  | "rule"
  | "group"
  | "triangle"
  | "diamond"
  | "bars"
  | "line"
  | "matrix"
  | "calendar"
  | "timeline"
  | "map"
  | "gallery"
  | "network"
  | "table"
  | "folder"
  | "query";

const marks: Record<string, Mark> = {
  [owl("Class").value]: "class",
  [rdfs("Class").value]: "class",
  [rdf("Property").value]: "class",
  ...Object.fromEntries(
    [
      "ObjectProperty",
      "DatatypeProperty",
      "AnnotationProperty",
      "OntologyProperty",
      "FunctionalProperty",
      "InverseFunctionalProperty",
      "TransitiveProperty",
      "SymmetricProperty",
      "AsymmetricProperty",
      "ReflexiveProperty",
      "IrreflexiveProperty",
    ].map((name) => [owl(name).value, "class" as const]),
  ),
  [owl("Restriction").value]: "restriction",
  [owl("NamedIndividual").value]: "individual",
  [sh("NodeShape").value]: "shape",
  [sh("PropertyShape").value]: "shape",
  [sh("Shape").value]: "shape",
  [sh("PropertyGroup").value]: "group",
  [sh("SPARQLConstraint").value]: "constraint",
  [sh("SPARQLRule").value]: "rule",
  [sh("TripleRule").value]: "rule",
  [sh("Rule").value]: "rule",
  // The named graph itself: an ontology is OWL's, a shapes graph a square and a data graph a
  // triangle of SHACL's.
  [owl("Ontology").value]: "class",
  [sh("ShapesGraph").value]: "shape",
  [sh("DataGraph").value]: "triangle",
  // A graph of saved queries, and what is in it.
  [visualisationGraph.value]: "bars",
  [st("Folder").value]: "folder",
  [st("Query").value]: "query",
  [st("BarChart").value]: "bars",
  [st("TimeSeries").value]: "line",
  [st("Matrix").value]: "matrix",
  [st("Calendar").value]: "calendar",
  [st("Timeline").value]: "timeline",
  [st("Map").value]: "map",
  [st("Gallery").value]: "gallery",
  [st("Network").value]: "network",
  [st("Table").value]: "table",
};
// The dataset a metadata graph describes; a dcat:Dataset in a data graph is a resource like any other.
const isMetadataType = (type: Resource, metadata: boolean) =>
  metadata && type.value === dcatDataset.value;

const markOf = (type: Resource, metadata: boolean): Mark | undefined =>
  isMetadataType(type, metadata) ? "diamond" : marks[type.value];

// A type's mark, wherever a type is shown: the heading's chips, a breadcrumb's crumbs and a host's
// own list (the dataset page's file browser). One component, so a type reads the same everywhere.
// The mark takes the colour of the text around it.
export function TypeMark({
  type,
  metadata = false,
  className,
}: {
  type: Resource;
  // The type is that of a metadata graph (see graphKindMessage).
  metadata?: boolean;
  className?: string;
}) {
  const mark = markOf(type, metadata);
  if (!mark) return null;
  return (
    <span
      className={["st-tree__icon", `st-tree__icon--${mark}`, className].filter(Boolean).join(" ")}
      aria-hidden="true"
    />
  );
}

// The word for what is in a graph of saved queries, as a message id.
const itemKinds: Record<string, string> = {
  [st("Folder").value]: "kind-folder",
  [st("Query").value]: "kind-query",
  [st("BarChart").value]: "kind-bar-chart",
  [st("TimeSeries").value]: "kind-time-series",
  [st("Matrix").value]: "kind-matrix",
  [st("Calendar").value]: "kind-calendar",
  [st("Timeline").value]: "kind-timeline",
  [st("Map").value]: "kind-map",
  [st("Gallery").value]: "kind-gallery",
  [st("Network").value]: "kind-network",
  [st("Table").value]: "kind-table",
};
export const itemKindMessage = (type: Resource): string | undefined => itemKinds[type.value];

const visualisationTypes = new Set([visualisationGraph.value, ...Object.keys(itemKinds)]);

// A type's chip class: its vocabulary's colour, except a data graph, which the app shows in its own
// data colour (blue) apart from the shapes graph's SHACL yellow. The mark above still says it is a
// SHACL kind.
const typeChipClass = (type: Resource, metadata = false) =>
  isMetadataType(type, metadata)
    ? "st-chip vocabulary-metadata"
    : type.value === sh("DataGraph").value
      ? "st-chip vocabulary-data"
      : visualisationTypes.has(type.value)
        ? "st-chip vocabulary-visualisations"
        : vocabularyClass("st-chip", vocabularyOf(type));

// A type that is a class of a model, not one the manager knows by itself, such as a node shape.
const isModelClass = (type: Resource): boolean =>
  type.termType === "NamedNode" && !topicOf(type) && !vocabularyOf(type) && !markOf(type, false);

// The type whose mark a type has: a class of a model has that of a class.
const markedAs = (type: Resource): Resource => (isModelClass(type) ? owl("Class") : type);

const chipClass = (type: Resource) =>
  isModelClass(type) ? vocabularyClass("st-chip", "owl") : typeChipClass(type);

// A type in the heading. One the manager knows by itself, such as a node shape, opens what explains it
// (AboutFlyOut). Any other links to where it is described, as a link to it in the page is (useClassLink):
// its class page, here or in another graph of the host's. A dcat:Dataset is as often a class of the data as
// the manager's, so its own page goes first. A class the manager does not know has the mark and colour
// of one, apart from the shapes beside it (DescribedByChip).
function TypeChip({
  type,
  title,
  children,
}: {
  type: Resource;
  title: string;
  children: ReactNode;
}) {
  const resolveLink = useClassLink();
  const topic = topicOf(type);
  const described =
    type.termType === "NamedNode" && (!topic || type.equals(dcatDataset))
      ? resolveLink(type.value)
      : undefined;
  const className = chipClass(type);
  const content = (
    <>
      <TypeMark type={markedAs(type)} />
      {children}
    </>
  );
  if (topic && !described) {
    return (
      <Link to={aboutLink(topic.id)} className={className} title={title}>
        {content}
      </Link>
    );
  }
  if (!described) {
    return (
      <span className={className} title={title}>
        {content}
      </span>
    );
  }
  return (
    <a {...described} className={className} title={title}>
      {content}
    </a>
  );
}

const noShapes: Detail[] = [];

// A node's heading: the classes it is an instance of as chips before its label, its IRI below.
// A blank node has no IRI to show. A shape, constraint or rule is struck through when deactivated.
export function SubjectHeading({
  term,
  label,
  fallbacks = {},
  actions = {},
  shapes = noShapes,
}: {
  term: Resource;
  // Its label, when it is known by other means than the data model's, such as a data graph's
  // resource by its hierarchy's shui:LabelRole.
  label?: string;
  fallbacks?: HeadingFallbacks;
  actions?: HeadingActions;
  // The shapes it is shown through, for a data graph's resource: in one chip with its class when they
  // have the same name (DescribedByChip), else after its classes.
  shapes?: Detail[];
}) {
  const dataModel = useDataModel();
  const origin = useOrigin();
  const termLabel = useTermLabel();
  const bestByLanguage = useBestByLanguage();
  const { l10n } = useLocalization();
  const types = new Map<string, Resource | string>();
  for (const { object } of dataModel.store.getQuads(term, rdf("type"))) {
    if (object.termType === "NamedNode" || object.termType === "BlankNode") {
      types.set(termKey(object), object);
    }
  }
  if (types.size === 0 && fallbacks.type) types.set("fallback", fallbacks.type);
  // The word that stands in for a type.
  const fallbackType = [...types.values()].find((type) => typeof type === "string");
  // A graph's own kind reads as its word (Knowledge, Shapes, Data); any other type by
  // its label, as the breadcrumb does.
  const kindLabel = (type: Resource) => {
    const kind = graphKindMessage(type) ?? itemKindMessage(type);
    return kind ? l10n.getString(kind) : undefined;
  };
  const chipLabels = typeChipLabels([...types.values()], termLabel, dataModel, kindLabel);
  const typeDetails = [...types.entries()].flatMap(([key, type], index) =>
    typeof type === "string"
      ? []
      : {
          key,
          type,
          kind: "class" as const,
          label: chipLabels[index],
          chip: (
            <TypeChip type={type} title={termTitle(type, dataModel)}>
              {chipLabels[index]}
            </TypeChip>
          ),
        },
  );
  // A class and the shapes with its name are one chip; any other shape has its own.
  const sameName = (a: Detail, b: Detail) => a.label.toLowerCase() === b.label.toLowerCase();
  const otherShapes = shapes.filter((shape) => !typeDetails.some((type) => sameName(type, shape)));
  // Its prefix, as its row in the sidebar's tree has it: an imported term's from its import.
  const placement = { origin, ...placementOf(dataModel, term) };
  const prefix = prefixMarkOf(term, placement, dataModel);
  const { dataModelIRI } = dataModel;
  const icon = term.equals(dataModelIRI)
    ? graphIcon(dataModel.store.getQuads(dataModelIRI, st("icon")), dataModelIRI)
    : undefined;

  return (
    <header
      className={
        actions.deactivate && isDeactivated(dataModel, term)
          ? "st-heading st-heading--deactivated"
          : "st-heading"
      }
    >
      {(prefix || types.size > 0 || shapes.length > 0) && (
        <ul className="st-heading__types">
          {prefix && (
            <li className="st-heading__prefix">
              <PrefixChip mark={prefix} own={placement.origin === "managed"} link />
            </li>
          )}
          {fallbackType && (
            <li className="st-chip">
              <Localized id={fallbackType} />
            </li>
          )}
          {typeDetails.map((detail) => {
            const named = shapes.filter((shape) => sameName(detail, shape));
            if (named.length === 0) return <li key={detail.key}>{detail.chip}</li>;
            return (
              <DescribedByChip
                key={detail.key}
                label={detail.label}
                className={chipClass(detail.type)}
                marks={
                  <>
                    <TypeMark type={markedAs(detail.type)} />
                    {/* One for each shape. */}
                    {named.map(({ key }) => (
                      <TypeMark key={key} type={sh("NodeShape")} className="vocabulary-shacl" />
                    ))}
                  </>
                }
                details={[detail, ...named]}
              />
            );
          })}
          {otherShapes.map(({ key, chip }) => (
            <li key={key}>{chip}</li>
          ))}
        </ul>
      )}
      <h2>
        {icon && <GraphIcon icon={icon} />}
        {label ?? termLabel(term, fallbacks.label?.(term, dataModel.store, bestByLanguage, l10n))}
        {isDeprecated(dataModel, term) && (
          <Localized id="term-deprecated">
            <span className="st-heading__deprecated" />
          </Localized>
        )}
        <ProblemShield term={term} withMembers />
      </h2>
      <div className="st-heading__actions">
        {origin === "managed" && actions.edit && (
          <EditButton
            term={term}
            label={label}
            at={actions.edit.at}
            startingQuads={actions.edit.startingQuads}
            {...actions.edit.shapes}
          />
        )}
        {origin === "imported" && actions.deactivate && <DeactivateButton term={term} />}
        {actions.createShape && <CreateShapeButton term={term} />}
        {/* Delete last, under a line: see .st-actions-menu. */}
        <ActionsMenu>
          {/* The buttons beside the menu, in it on a narrow screen (layout.css). The dialog stays
              EditButton's: in a closed menu it could not open by its URL. */}
          <div className="st-actions-menu__narrow">
            {origin === "managed" && actions.edit && <EditLink at={actions.edit.at} />}
            {origin === "imported" && actions.deactivate && <DeactivateButton term={term} />}
            {actions.createShape && <CreateShapeButton term={term} />}
          </div>
          {origin === "managed" && actions.delete && term.termType === "NamedNode" && (
            <RenameButton term={term} />
          )}
          {origin === "imported" && actions.specialise && <SpecialiseButton term={term} />}
          {actions.preview === "class" && <PreviewButton term={term} />}
          {actions.preview === "shape" && <ShapePreviewButton term={term} />}
          <TurtleButton term={term} label={label} scope={actions.turtle} />
          {origin === "managed" && actions.delete && <DeleteButton term={term} label={label} />}
        </ActionsMenu>
      </div>
      {term.termType === "NamedNode" && <HeadingIri iri={term.value} />}
    </header>
  );
}

// A graph's own rdf:type(s) as chips, exactly as the start page's heading shows them for the graph
// itself: for a host that lists a dataset's graphs without opening them, such as the dataset page's
// file browser. Each type carries the label the host resolved from the graph's own source; a graph
// that declares none at all shows `fallback`, as the heading does ("Named graph").
export function GraphTypeChips({
  types,
  fallback,
  className,
}: {
  // `metadata`: the type is that of the dataset's metadata graph.
  types: { type: Resource; label?: string; metadata?: boolean }[];
  fallback: string;
  className?: string;
}) {
  const { l10n } = useLocalization();
  return (
    <span className={["st-heading__types", className].filter(Boolean).join(" ")}>
      {types.length === 0 ? (
        <span className="st-chip">
          <Localized id={fallback} />
        </span>
      ) : (
        types.map(({ type, label, metadata = false }) => {
          const kind = graphKindMessage(type, metadata);
          return (
            <span key={termKey(type)} className={typeChipClass(type, metadata)} title={type.value}>
              <TypeMark type={type} metadata={metadata} />
              {kind ? l10n.getString(kind) : (label ?? type.value)}
            </span>
          );
        })
      )}
    </span>
  );
}

// The subject's IRI below its heading: as a prefixed name when one of the data model's prefixes
// fits, the full IRI on hover. The button after it copies the full IRI.
export function HeadingIri({ iri }: { iri: string }) {
  // No data model in a host's help (HelpDialog).
  const dataModel = use(DataModelContext);
  const compact = dataModel ? prefixedName(iri, dataModel) : undefined;
  return (
    <p className="st-heading__iri">
      <span title={compact ? iri : undefined}>{compact ?? iri}</span>
      <CopyButton key={iri} text={iri} label="copy-iri" />
    </p>
  );
}

// Chips that would read the same, such as owl:Class and rdfs:Class (both "Class"), get their
// vocabulary's prefix after the label: "Class (owl)", "Class (rdfs)". Without a prefix, the IRI.
function typeChipLabels(
  types: (Resource | string)[],
  termLabel: (term: Resource) => string,
  dataModel: DataModel,
  kindLabel: (type: Resource) => string | undefined,
): string[] {
  const labels = types.map((type) =>
    typeof type === "string" ? type : (kindLabel(type) ?? termLabel(type)),
  );
  return types.map((type, index) => {
    const label = labels[index];
    if (typeof type === "string" || labels.indexOf(label) === labels.lastIndexOf(label)) {
      return label;
    }
    const prefixed =
      type.termType === "NamedNode" ? prefixedIri(type, dataModel.prefixes) : undefined;
    const prefix = prefixed?.includes(":") ? prefixed.slice(0, prefixed.indexOf(":")) : undefined;
    return prefix ? `${label} (${prefix})` : `${label} (${termTitle(type, dataModel)})`;
  });
}
