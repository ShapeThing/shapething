import { Localized } from "@fluent/react";
import { Suspense, useId, useState, type ReactNode } from "react";
import { Navigate, useLocation, useOutlet } from "react-router";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { isImported, isOwn } from "../data-model/editGraphs.ts";
import { segmentToTerm } from "../data-model/segments.ts";
import { useKeepAliveOutlet } from "./KeepAliveOutlet.tsx";
import "./listDetail.css";
import { listIcon, PanelButton } from "./PanelButtons.tsx";
import { createResizer } from "./Resizer.tsx";

// One width for every list column, so switching between Properties, Queries and Rules keeps it.
// The minimum matches the CSS in listDetail.css (22rem at the default font size, as the sidebar).
const ListResizer = createResizer({
  property: "--st-list-width",
  storageKey: "st-list-width",
  min: () => 352,
  max: 560,
  label: "resize-list",
});

// The list on the left acts as vertical tabs; the selected item's route renders on the right.
// `empty` fills the right column while nothing is selected, e.g. when the list has no items.
// `title` and `filter.placeholder` are message ids, the latter with .placeholder and .aria-label.
// `filter`: a search field above the list; the caller filters its children by its text. Its
// `chips`, such as the Status row, go below it. `count`: after the title, such as how many items are
// the subject's own. `actions`: tools for the list, such as Expand all, next to the search field.
// `create`: New buttons, after the title. Every list is laid out the same: with a search field, it
// and the tools head the column and the title with the New buttons is a row right above the list;
// without one, the title, tools and New buttons head the column.
export function ListDetail({
  title,
  count,
  actions,
  create,
  empty,
  filter,
  children,
}: {
  title: string;
  count?: ReactNode;
  actions?: ReactNode;
  create?: ReactNode;
  empty?: ReactNode;
  filter?: {
    value: string;
    onChange: (value: string) => void;
    placeholder: string;
    chips?: ReactNode;
  };
  children: ReactNode;
}) {
  const { outlet, kept } = useKeepAliveOutlet();
  const titleId = useId();
  // On a narrow screen the list is behind a button, until another item is opened, as the panels of
  // PanelButtons. With nothing selected it shows by itself (listDetail.css).
  const { key: page } = useLocation();
  const [openedOn, setOpenedOn] = useState<string>();
  const open = openedOn === page;
  const heading = (
    <h3 id={titleId} className="st-list-detail__title">
      <Localized id={title} />
      {count !== undefined && (
        <Suspense fallback={null}>
          <span className="st-manager__section-count">{count}</span>
        </Suspense>
      )}
    </h3>
  );
  const search = filter && (
    <Localized id={filter.placeholder} attrs={{ placeholder: true, "aria-label": true }}>
      <input
        type="search"
        className="st-manager__filter-input"
        value={filter.value}
        onChange={(event) => filter.onChange(event.target.value)}
      />
    </Localized>
  );

  return (
    <div className="st-list-detail" data-list={open ? "open" : outlet ? "closed" : undefined}>
      <div className="st-list-detail__toggle">
        <PanelButton
          label={title}
          icon={listIcon}
          open={open}
          onClick={() => setOpenedOn(open ? undefined : page)}
        />
      </div>
      <div className="st-list-detail__list">
        <header className="st-list-detail__header">
          {search ?? heading}
          {actions}
          {!search && create && <div className="st-list-detail__actions">{create}</div>}
        </header>
        {filter?.chips && (
          <div className="st-list-detail__filter">
            <div className="st-manager__filter-rows">{filter.chips}</div>
          </div>
        )}
        {search && (
          <div className="st-list-detail__create">
            {heading}
            {create && <div className="st-list-detail__actions">{create}</div>}
          </div>
        )}
        <nav className="st-list-detail__tabs" aria-labelledby={titleId}>
          {children}
        </nav>
        <ListResizer />
      </div>
      <div className="st-list-detail__content">
        {kept}
        {!outlet && <div className="st-list-detail__empty">{empty}</div>}
      </div>
    </div>
  );
}

// Selects the first item (`to` is its segment) when none is, so the detail column is never empty.
// Not one that was just deleted: right after an edit the list still shows it, until its query has
// run again (useCached).
export function SelectFirst({ to }: { to: string | undefined }) {
  const outlet = useOutlet();
  const dataModel = useDataModel();
  const term = to === undefined ? undefined : segmentToTerm(to, dataModel);
  const exists = term && (isOwn(dataModel, term) || isImported(dataModel, term));
  return !outlet && exists ? <Navigate to={`./${to}`} replace /> : null;
}
