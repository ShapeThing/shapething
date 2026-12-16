import { Localized } from "@fluent/react";
import { useId, type ReactNode } from "react";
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
// `chips`, such as the Status row, go below it. `search: false` leaves the field out, the chips
// stay.
export function ListDetail({
  title,
  actions,
  empty,
  filter,
  children,
}: {
  title: string;
  actions?: ReactNode;
  empty?: ReactNode;
  filter?: {
    value: string;
    onChange: (value: string) => void;
    placeholder: string;
    chips?: ReactNode;
    search?: boolean;
  };
  children: ReactNode;
}) {
  const { outlet, kept } = useKeepAliveOutlet();
  const titleId = useId();
  return (
    <div className="st-list-detail">
      <div className="st-list-detail__list">
        <header className="st-list-detail__header">
          <h3 id={titleId} className="st-list-detail__title">
            <Localized id={title} />
          </h3>
          {actions}
        </header>
        {filter && (filter.search !== false || filter.chips) && (
          <div className="st-list-detail__filter">
            {filter.search !== false && (
              <Localized id={filter.placeholder} attrs={{ placeholder: true, "aria-label": true }}>
                <input
                  type="search"
                  className="st-manager__filter-input"
                  value={filter.value}
                  onChange={(event) => filter.onChange(event.target.value)}
                />
              </Localized>
            )}
            {filter.chips && <div className="st-manager__filter-rows">{filter.chips}</div>}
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
