import { Localized } from "@fluent/react";
import { SidebarHeader } from "./NamedGraphPage.tsx";
import { SidebarIcon } from "./Sidebar.tsx";

// The sidebar of a data graph: the lenses that show its data. None is there yet; the SKOS lens
// (concept schemes and their hierarchy) comes first.
export function DataSidebar({ onCollapse }: { onCollapse: () => void }) {
  return (
    <aside className="st-manager__sidebar">
      <div className="st-manager__sidebar-top">
        <SidebarHeader />
        <div className="st-manager__filter">
          <div className="st-manager__filter-search">
            <span className="st-manager__lens-title">
              <Localized id="data-sidebar-title" />
            </span>
            <Localized id="sidebar-collapse" attrs={{ "aria-label": true, title: true }}>
              <button
                type="button"
                className="st-manager__icon-button"
                aria-expanded="true"
                onClick={onCollapse}
              >
                <SidebarIcon />
              </button>
            </Localized>
          </div>
        </div>
      </div>
      <p className="st-manager__lens-empty">
        <Localized id="data-sidebar-no-lens" />
      </p>
    </aside>
  );
}
