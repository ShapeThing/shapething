import { Breadcrumb } from "./Breadcrumb.tsx";
import { ContentLanguageProvider, ContentLanguageSelect } from "./contentLanguage.tsx";
import { KeepAliveOutlet } from "./KeepAliveOutlet.tsx";
import { usePerspective } from "./paths.ts";
import { SaveButton } from "./SaveButton.tsx";
import { DataSidebar } from "./DataSidebar.tsx";
import { useGraphTypes } from "./graphTypes.ts";
import { Sidebar, SidebarIcon } from "./Sidebar.tsx";
import { useStored } from "./storage.ts";
import { Localized } from "@fluent/react";
import { useMatch } from "react-router";
import { SidebarFiltersProvider } from "./sidebarFilters.tsx";
import "./layout.css";

export function Layout() {
  // Knowledge or Shapes: the page and the sidebar take its colour, see layout.css.
  // The start page, the named graph's own, has a colour of its own.
  // The sidebar and the start page's colour follow what the graph is (its rdf:type, see
  // useGraphTypes). A graph that is neither a data model nor a data graph, such as a file that
  // declares no kind, is neutral: it is not shown as a data model.
  const { lens, isDataModel } = useGraphTypes();
  const atStart = useMatch("/");
  const editing = useMatch("/edit");
  // A resource of a data graph, a concept say, in the data graph's colour.
  const resource = useMatch("/data/*");
  const perspective =
    usePerspective() ??
    (resource
      ? "data-graph"
      : atStart || editing
        ? lens === "data"
          ? "data-graph"
          : isDataModel
            ? "named-graph"
            : "plain"
        : undefined);
  // Hidden for more room for the page, as last left in this browser. It stays rendered, as it was.
  const [collapsed, setCollapsed] = useStored("st-sidebar-collapsed", parseCollapsed, String);
  return (
    <ContentLanguageProvider>
      <SidebarFiltersProvider>
        <div
          className="st-manager"
          data-perspective={perspective}
          data-sidebar={collapsed ? "collapsed" : undefined}
        >
          {lens === "data" ? (
            <DataSidebar onCollapse={() => setCollapsed(true)} />
          ) : (
            <Sidebar onCollapse={() => setCollapsed(true)} />
          )}
          <main className="st-manager__main">
            <div className="st-manager__toolbar">
              {collapsed && (
                <Localized id="sidebar-expand" attrs={{ "aria-label": true, title: true }}>
                  <button
                    type="button"
                    className="st-manager__icon-button st-manager__sidebar-expand"
                    aria-expanded="false"
                    onClick={() => setCollapsed(false)}
                  >
                    <SidebarIcon />
                  </button>
                </Localized>
              )}
              <Breadcrumb />
              <ContentLanguageSelect />
              <SaveButton />
            </div>
            <KeepAliveOutlet />
          </main>
        </div>
      </SidebarFiltersProvider>
    </ContentLanguageProvider>
  );
}

const parseCollapsed = (stored: string | null) => stored === "true";
