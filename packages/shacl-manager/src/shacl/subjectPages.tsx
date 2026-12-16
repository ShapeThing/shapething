import { Localized, useLocalization } from "@fluent/react";
import { Suspense, useDeferredValue, useState } from "react";
import { NavLink } from "react-router";
import { CreateButton } from "../app/edit/CreateButton.tsx";
import { ListDetail, SelectFirst } from "../app/ListDetail.tsx";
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
import { ShapePropertyChips, ShapePropertyTree } from "./ShapePropertyTree.tsx";
import { FilterSettingsButton } from "../app/FilterSettings.tsx";
import { FiltersScope, useFilterState, type FilterRow } from "../app/sidebarFilters.tsx";

// A class's property filters (ClassProperties), but Profile: every row here is a property shape.
const shapePropertyFilterRows: FilterRow[] = ["search", "from", "imports", "prefixes", "status"];
import { type Subject, useSubject } from "./useSubject.ts";

// The route of the Properties tab's New group dialog, beside New property's (NEW).
export const NEW_GROUP = "new-group";
// Below the Properties tab, before a group's segment: its page, in the shape it is in.
export const GROUP = "group";

// Its Edit button is in the section's heading (see routes.tsx).
export function SubjectMeta() {
  const subject = useSubject();
  if (!subject) return null;
  return <MetaView term={subject.term} shapes={shaclMeta.shape} />;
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
  const search = !grouped || settings.search;
  // A search field the settings hide doesn't filter either.
  const query = useDeferredValue(search ? text.trim().toLowerCase() : "");
  const anyChips = settings.from || settings.imports || settings.prefixes || settings.status;
  const { expansion, expand } = useExpansion(query);

  return (
    <ListDetail
      title={tab.label}
      filter={{
        value: text,
        onChange: setText,
        placeholder: tab.filter,
        search,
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
        subject?.kind === "shape" && (
          <div className="st-list-detail__actions">
            {grouped && <ExpansionButtons expand={expand} />}
            {grouped && (
              <div className="st-tree__actions">
                <FiltersScope value={filters}>
                  <FilterSettingsButton
                    label="property-settings-button"
                    description="shape-property-settings-description"
                    filters={shapePropertyFilterRows}
                  />
                </FiltersScope>
              </div>
            )}
            {/* Only a shape of the data model's own takes new ones. A group to put the shape's
                properties in: the tree offers it to drop one on. */}
            {origin === "managed" && tab === listTabs.properties && (
              <CreateButton
                {...shaclMeta.shape.edit}
                label="new-group"
                kind="group"
                type={sh("PropertyGroup")}
                path={NEW_GROUP}
                to={() => "."}
              />
            )}
            {origin === "managed" && (
              <CreateButton
                {...tab.shapes.edit}
                label={create.label}
                kind={create.kind}
                type={create.type}
                links={(node) => [factory.quad(subject.term, create.predicate, node)]}
                to={(segment) => `./${segment}`}
              />
            )}
          </div>
        )
      }
    >
      {subject && (
        <Suspense fallback={<Localized id="loading" />}>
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

export const PropertiesCount = () => <ListCount tab={listTabs.properties} />;
export const QueriesCount = () => <ListCount tab={listTabs.queries} />;
export const RulesCount = () => <ListCount tab={listTabs.rules} />;
