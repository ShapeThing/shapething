import { Localized } from "@fluent/react";
import type { ReactLocalization } from "@fluent/react";
import { useLocalization } from "@fluent/react";
import type { Quad, Term } from "@rdfjs/types";
import { owl, prefixedIri, rdf, rdfs, sh } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { isDeprecated } from "../data-model/deprecated.ts";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { isDeactivated } from "../data-model/editGraphs.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { termKey, type Resource } from "../data-model/rdf.ts";
import { graphKindMessage } from "./graphTypes.ts";
import { ActionsMenu } from "./ActionsMenu.tsx";
import { CreateShapeButton } from "./edit/CreateShapeButton.tsx";
import { DeactivateButton } from "./edit/DeactivateButton.tsx";
import { DeleteButton } from "./edit/DeleteButton.tsx";
import { EditButton } from "./edit/EditButton.tsx";
import { RenameButton } from "./edit/RenameButton.tsx";
import { SpecialiseButton } from "./edit/SpecialiseButton.tsx";
import { PreviewButton, ShapePreviewButton } from "../owl/PreviewButton.tsx";
import { markOf as prefixMarkOf, placementOf, prefixedName } from "./navigation/navigation.ts";
import { PrefixChip } from "./PrefixChip.tsx";
import { ProblemShield } from "./ProblemShield.tsx";
import { useOrigin } from "./paths.ts";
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

// The sidebar's mark for a type: a circle for a class or property (knowledge), a square for a
// shape, the group mark for a property group. It says which perspective a page is in, as the
// sidebar's rows do.
const marks: Record<string, "class" | "shape" | "group"> = {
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
  [sh("NodeShape").value]: "shape",
  [sh("PropertyShape").value]: "shape",
  [sh("Shape").value]: "shape",
  [sh("PropertyGroup").value]: "group",
  // The data model itself: an ontology is OWL's, a shapes graph SHACL's.
  [owl("Ontology").value]: "class",
  [sh("ShapesGraph").value]: "shape",
};
const markOf = (type: Resource) => marks[type.value];

// A node's heading: the classes it is an instance of as chips before its label, its IRI below.
// A blank node has no IRI to show. A shape, constraint or rule is struck through when deactivated.
export function SubjectHeading({
  term,
  label,
  fallbacks = {},
  actions = {},
}: {
  term: Resource;
  // Its label, when it is known by other means than the data model's, such as a data graph's
  // resource by its hierarchy's shui:LabelRole.
  label?: string;
  fallbacks?: HeadingFallbacks;
  actions?: HeadingActions;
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
  // A graph's own kind reads as its word (Ontology, Shapes graph, Data graph); any other type by
  // its label, as the breadcrumb does.
  const kindLabel = (type: Resource) => {
    const kind = graphKindMessage(type);
    return kind ? l10n.getString(kind) : undefined;
  };
  const chipLabels = typeChipLabels([...types.values()], termLabel, dataModel, kindLabel);
  // Its prefix, as its row in the sidebar's tree has it: an imported term's from its import.
  const placement = { origin, ...placementOf(dataModel, term) };
  const prefix = prefixMarkOf(term, placement, dataModel);

  return (
    <header
      className={
        actions.deactivate && isDeactivated(dataModel, term)
          ? "st-heading st-heading--deactivated"
          : "st-heading"
      }
    >
      {(prefix || types.size > 0) && (
        <ul className="st-heading__types">
          {prefix && (
            <li className="st-heading__prefix">
              <PrefixChip mark={prefix} own={placement.origin === "managed"} />
            </li>
          )}
          {[...types.entries()].map(([key, type], index) =>
            typeof type === "string" ? (
              <li key={key} className="st-chip">
                <Localized id={type} />
              </li>
            ) : (
              <li
                key={key}
                className={vocabularyClass("st-chip", vocabularyOf(type))}
                title={termTitle(type, dataModel)}
              >
                {markOf(type) && (
                  <span
                    className={`st-tree__icon st-tree__icon--${markOf(type)}`}
                    aria-hidden="true"
                  />
                )}
                {chipLabels[index]}
              </li>
            ),
          )}
        </ul>
      )}
      <h2>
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
            at={actions.edit.at}
            startingQuads={actions.edit.startingQuads}
            {...actions.edit.shapes}
          />
        )}
        {origin === "imported" && actions.deactivate && <DeactivateButton term={term} />}
        {actions.createShape && <CreateShapeButton term={term} />}
        {/* Delete last, under a line: see .st-actions-menu. */}
        <ActionsMenu>
          {origin === "managed" && actions.delete && term.termType === "NamedNode" && (
            <RenameButton term={term} />
          )}
          {origin === "imported" && actions.specialise && <SpecialiseButton term={term} />}
          {actions.preview === "class" && <PreviewButton term={term} />}
          {actions.preview === "shape" && <ShapePreviewButton term={term} />}
          <TurtleButton term={term} scope={actions.turtle} />
          {origin === "managed" && actions.delete && <DeleteButton term={term} />}
        </ActionsMenu>
      </div>
      {term.termType === "NamedNode" && <HeadingIri iri={term.value} />}
    </header>
  );
}

// The subject's IRI below its heading: as a prefixed name when one of the data model's prefixes
// fits, the full IRI on hover.
export function HeadingIri({ iri }: { iri: string }) {
  const compact = prefixedName(iri, useDataModel());
  return (
    <p className="st-heading__iri" title={compact ? iri : undefined}>
      {compact ?? iri}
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
