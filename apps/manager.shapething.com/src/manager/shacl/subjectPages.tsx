import { Localized, useLocalization } from "@fluent/react";
import { Suspense, useDeferredValue, useState } from "react";
import { Navigate, NavLink } from "react-router";
import { CreateButton } from "../app/edit/CreateButton.tsx";
import { ListDetail, SelectFirst } from "../app/ListDetail.tsx";
import { PropertyCount } from "../app/PropertyCount.tsx";
import { ExpansionButtons, ExpansionContext, useExpansion } from "../app/Tree.tsx";
import { MetaView } from "../app/MetaView.tsx";
import { ProblemShield } from "../app/ProblemShield.tsx";
import { useOrigin, type Origin } from "../app/paths.ts";
import { termTitle, useBestByLanguage, useTermLabel } from "../app/termLabel.ts";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { deactivatedClass } from "../data-model/editGraphs.ts";
import { factory, termKey, type Resource } from "../data-model/rdf.ts";
import { sh } from "@shapething/shacl-renderer";
import { termToSegment } from "../data-model/segments.ts";
import { useCached } from "../data-model/storeCache.ts";
import { listItems, listTabs, type ListTab } from "./listTabs.ts";
import { shaclMeta } from "./metaShapes.ts";
import { RelatedShapesSection } from "./RelatedShapes.tsx";
import { shapePropertyCount } from "./propertyTree.ts";
import { ShapePropertyChips, ShapePropertyTree, useShapeProperties } from "./ShapePropertyTree.tsx";
import { FilterSettingsButton } from "../app/FilterSettings.tsx";
import { FiltersScope, useFilterState, type FilterRow } from "../app/sidebarFilters.tsx";

// A class's property filters (ClassProperties), but Profile: every row here is a property shape.
const shapePropertyFilterRows: FilterRow[] = ["from", "imports", "prefixes", "status"];
import { type Subject, useSubject } from "./useSubject.ts";

// The route of the Properties tab's New group dialog, beside New property's (NEW).
export const NEW_GROUP = "new-group";
// Below the Properties tab, before a group's segment: its page, in the shape it is in.
export const GROUP = "group";

// Its Edit button is in the section's heading (see routes.tsx).
export function SubjectMeta() {
  const subject = useSubject();
  const origin = useOrigin();
  if (!subject) return null;
  return (
    <MetaView
      term={subject.term}
      shapes={shaclMeta.shape}
      below={<RelatedShapesSection subject={subject} origin={origin} />}
    />
  );
}

// Where a subject's page opens: on its properties, or without any on its queries, or else its rules, as
// a shape can be nothing but queries. With none of them on the properties, to add the first.
export function OpenFirstList() {
  const subject = useSubject();
  return (
    subject && (
      <Suspense
        fallback={
          <p>
            <Localized id="loading" />
          </p>
        }
      >
        <FirstList subject={subject} />
      </Suspense>
    )
  );
}

function FirstList({ subject }: { subject: Subject }) {
  const dataModel = useDataModel();
  const origin = useOrigin();
  const properties = useCached(listItems(dataModel, listTabs.properties, subject, origin));
  const queries = useCached(listItems(dataModel, listTabs.queries, subject, origin));
  const rules = useCached(listItems(dataModel, listTabs.rules, subject, origin));
  // A shape's list has its inherited properties too.
  const hasProperties =
    properties.length > 0 ||
    (subject.kind === "shape" && shapePropertyCount(dataModel, subject.term) > 0);
  const first =
    hasProperties || (queries.length === 0 && rules.length === 0)
      ? "properties"
      : queries.length > 0
        ? "queries"
        : "rules";
  return <Navigate to={first} replace />;
}

export function SubjectList({ tab }: { tab: ListTab }) {
  const subject = useSubject();
  const origin = useOrigin();
  const { create } = tab;
  const [text, setText] = useState("");
  // A shape's properties are a tree, its groups opening and closing (ShapePropertyTree), with
  // filters of its own, as a class's properties have (ClassProperties).
  const grouped = tab === listTabs.properties && subject?.kind === "shape";
  const filters = useFilterState("shapeProperties");
  const { settings } = filters;
  const query = useDeferredValue(text.trim().toLowerCase());
  const anyChips = settings.from || settings.imports || settings.prefixes || settings.status;
  const { expansion, expand } = useExpansion(query);

  // Only a shape of the data model's own takes new ones. A group to put the shape's properties in:
  // the tree offers it to drop one on.
  const newButtons = subject?.kind === "shape" && origin === "managed" && (
    <CreateButton
      types={[
        {
          ...tab.shapes.edit,
          label: create.label,
          name: "kind-property",
          description: "new-property-description",
          kind: create.kind,
          type: create.type,
          links: (node) => [factory.quad(subject.term, create.predicate, node)],
          to: (segment) => `./${segment}`,
        },
        ...(tab === listTabs.properties
          ? [
              {
                ...shaclMeta.shape.edit,
                label: "new-group",
                name: "kind-group",
                description: "new-group-description",
                kind: "group",
                type: sh("PropertyGroup"),
                path: NEW_GROUP,
                to: () => ".",
              },
            ]
          : []),
      ]}
    />
  );

  return (
    <ListDetail
      title={tab.label}
      filter={{
        value: text,
        onChange: setText,
        placeholder: tab.filter,
        chips: grouped && subject && anyChips && (
          <FiltersScope value={filters}>
            <Suspense fallback={null}>
              <ShapePropertyChips subject={subject} origin={origin} />
            </Suspense>
          </FiltersScope>
        ),
      }}
      empty={
        subject && (
          <Suspense>
            <EmptyMessage tab={tab} subject={subject} origin={origin} />
          </Suspense>
        )
      }
      actions={
        grouped && (
          <div className="st-list-detail__actions">
            <ExpansionButtons expand={expand} />
            <div className="st-tree__actions">
              <FiltersScope value={filters}>
                <FilterSettingsButton
                  label="property-settings-button"
                  description="shape-property-settings-description"
                  filters={shapePropertyFilterRows}
                />
              </FiltersScope>
            </div>
          </div>
        )
      }
      create={newButtons}
      count={grouped && subject && <ShapePropertyCounts subject={subject} origin={origin} />}
    >
      {subject && (
        <Suspense
          fallback={
            <p>
              <Localized id="loading" />
            </p>
          }
        >
          {/* A shape's own properties nest by their groups; a class or group page lists them. */}
          {grouped ? (
            <ExpansionContext value={expansion}>
              <FiltersScope value={filters}>
                <ShapePropertyTree subject={subject} origin={origin} query={query} />
              </FiltersScope>
            </ExpansionContext>
          ) : (
            <Items tab={tab} subject={subject} origin={origin} query={query} />
          )}
        </Suspense>
      )}
    </ListDetail>
  );
}

// `query`: lowercased text an item's label or IRI must contain; empty shows all.
function Items({
  tab,
  subject,
  origin,
  query,
}: {
  tab: ListTab;
  subject: Subject;
  origin: Origin;
  query: string;
}) {
  const dataModel = useDataModel();
  const items = useCached(listItems(dataModel, tab, subject, origin));
  const itemLabel = useItemLabel(tab);
  if (items.length === 0) return null;
  const shown = query
    ? items.filter(
        (item) =>
          itemLabel(item).toLowerCase().includes(query) || item.value.toLowerCase().includes(query),
      )
    : items;

  return (
    <>
      <SelectFirst to={termToSegment(items[0], dataModel)} />
      {shown.length === 0 && (
        <p>
          <Localized id={tab.noMatch} vars={{ query }} />
        </p>
      )}
      <ul>
        {shown.map((item) => {
          return (
            <li key={termKey(item)}>
              <NavLink
                to={`./${termToSegment(item, dataModel)}`}
                title={termTitle(item, dataModel)}
                className={deactivatedClass(dataModel, item)}
              >
                {itemLabel(item)}
                <ProblemShield term={item} />
              </NavLink>
            </li>
          );
        })}
      </ul>
    </>
  );
}

// Shown in the detail column: an empty list leaves nothing to select.
function EmptyMessage({
  tab,
  subject,
  origin,
}: {
  tab: ListTab;
  subject: Subject;
  origin: Origin;
}) {
  const dataModel = useDataModel();
  const items = useCached(listItems(dataModel, tab, subject, origin));
  return items.length === 0 ? (
    <p>
      <Localized id={tab.empty} />
    </p>
  ) : null;
}

export function useItemLabel(tab: ListTab | undefined): (term: Resource) => string {
  const { store } = useDataModel();
  const termLabel = useTermLabel();
  const bestByLanguage = useBestByLanguage();
  const { l10n } = useLocalization();
  return (term) => termLabel(term, tab?.fallbackLabel?.(term, store, bestByLanguage, l10n));
}

function ListCount({ tab }: { tab: ListTab }) {
  const subject = useSubject();
  return subject ? <ItemCount tab={tab} subject={subject} /> : null;
}

function ItemCount({ tab, subject }: { tab: ListTab; subject: Subject }) {
  const dataModel = useDataModel();
  const origin = useOrigin();
  return useCached(listItems(dataModel, tab, subject, origin)).length;
}

export const PropertiesCount = () => {
  const subject = useSubject();
  if (subject?.kind !== "shape") return <ListCount tab={listTabs.properties} />;
  return <ShapePropertiesCount subject={subject} />;
};

// After the list's title: the shape's own property shapes, then the inherited ones.
function ShapePropertyCounts({ subject, origin }: { subject: Subject; origin: Origin }) {
  const { properties, inheritedFrom } = useShapeProperties(subject, origin);
  return (
    <PropertyCount
      kind="shape"
      own={properties.length - inheritedFrom.size}
      inherited={inheritedFrom.size}
    />
  );
}

// A shape's own and its inherited property shapes together, as its tree shows them, as a class's
// tab counts its inherited properties too (ClassPropertiesCount).
function ShapePropertiesCount({ subject }: { subject: Subject }) {
  const { properties, inheritedFrom } = useShapeProperties(subject, useOrigin());
  return (
    <PropertyCount
      kind="shape"
      own={properties.length - inheritedFrom.size}
      inherited={inheritedFrom.size}
      total
    />
  );
}
export const QueriesCount = () => <ListCount tab={listTabs.queries} />;
export const RulesCount = () => <ListCount tab={listTabs.rules} />;
