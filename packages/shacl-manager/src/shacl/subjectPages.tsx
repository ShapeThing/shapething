import { Localized, useLocalization } from "@fluent/react";
import { Suspense, useDeferredValue, useState } from "react";
import { NavLink } from "react-router";
import { CreateButton } from "../app/edit/CreateButton.tsx";
import { ListDetail, SelectFirst } from "../app/ListDetail.tsx";
import { MetaView } from "../app/MetaView.tsx";
import { ProblemShield } from "../app/ProblemShield.tsx";
import { useOrigin, type Origin } from "../app/paths.ts";
import { termTitle, useBestByLanguage, useTermLabel } from "../app/termLabel.ts";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { deactivatedClass } from "../data-model/editGraphs.ts";
import { factory, termKey, type Resource } from "../data-model/rdf.ts";
import { termToSegment } from "../data-model/segments.ts";
import { useCached } from "../data-model/storeCache.ts";
import { listItems, listTabs, type ListTab } from "./listTabs.ts";
import { shaclMeta } from "./metaShapes.ts";
import { type Subject, useSubject } from "./useSubject.ts";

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
  const query = useDeferredValue(text.trim().toLowerCase());

  return (
    <ListDetail
      title={tab.label}
      filter={{ value: text, onChange: setText, placeholder: tab.filter }}
      empty={
        subject && (
          <Suspense>
            <EmptyMessage tab={tab} subject={subject} origin={origin} />
          </Suspense>
        )
      }
      actions={
        // Only a shape owns what it lists; a class or group page gathers it from several.
        subject?.kind === "shape" &&
        origin === "managed" && (
          <CreateButton
            {...tab.shapes.edit}
            label={create.label}
            kind={create.kind}
            type={create.type}
            links={(node) => [factory.quad(subject.term, create.predicate, node)]}
            to={(segment) => `./${segment}`}
          />
        )
      }
    >
      {subject && (
        <Suspense fallback={<Localized id="loading" />}>
          <Items tab={tab} subject={subject} origin={origin} query={query} />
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
