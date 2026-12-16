import { Localized } from "@fluent/react";
import { Suspense, useId, type ReactNode } from "react";
import { Navigate, useOutlet } from "react-router";
import { useKeepAliveOutlet } from "./KeepAliveOutlet.tsx";
import "./listDetail.css";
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
// the subject's own. `titleAbove`: the title in a row of its own right above the list, with the
// `create` buttons after it, and the search field in the header in its place.
export function ListDetail({
  title,
  count,
  actions,
  titleAbove = false,
  create,
  empty,
  filter,
  children,
}: {
  title: string;
  count?: ReactNode;
  actions?: ReactNode;
  titleAbove?: boolean;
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
    <div className="st-list-detail">
      <div className="st-list-detail__list">
        <header className="st-list-detail__header">
          {titleAbove ? search : heading}
          {actions}
        </header>
        {filter && (!titleAbove || filter.chips) && (
          <div className="st-list-detail__filter">
            {!titleAbove && search}
            {filter.chips && <div className="st-manager__filter-rows">{filter.chips}</div>}
          </div>
        )}
        {titleAbove && (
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
export function SelectFirst({ to }: { to: string | undefined }) {
  const outlet = useOutlet();
  return !outlet && to ? <Navigate to={`./${to}`} replace /> : null;
}

// After a list's title: its subject's own items, then how many it inherits, if any.
export function OwnAndInheritedCount({ own, inherited }: { own: number; inherited: number }) {
  return (
    <>
      {own}
      {inherited > 0 && (
        <Localized id="list-inherited-count" vars={{ count: inherited }} attrs={{ title: true }}>
          <span className="st-list-detail__inherited-count">+ {inherited}</span>
        </Localized>
      )}
    </>
  );
}
