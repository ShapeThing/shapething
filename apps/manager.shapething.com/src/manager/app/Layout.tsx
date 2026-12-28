import { Breadcrumb } from "./Breadcrumb.tsx";
import { ContentLanguageProvider, ContentLanguageSelect } from "./contentLanguage.tsx";
import { KeepAliveOutlet } from "./KeepAliveOutlet.tsx";
import { GRAPH_PATH, usePerspective } from "./paths.ts";
import { SaveButton } from "./SaveButton.tsx";
import { ClearFiltersButton, DataSidebar, ResourceCount } from "./DataSidebar.tsx";
import { GraphLensProvider, useGraphLens } from "./graphLens.tsx";
import { useGraphTypes } from "./graphTypes.ts";
import { listIcon, PanelButtons, type Panel } from "./PanelButtons.tsx";
import { Sidebar, SidebarIcon } from "./Sidebar.tsx";
import { useStored } from "./storage.ts";
import { Unlisted } from "./Unlisted.tsx";
import { Localized } from "@fluent/react";
import { Suspense, useState } from "react";
import { Navigate, useLocation, useMatch } from "react-router";
import { AboutFlyOut } from "../about/About.tsx";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { compactPath } from "../data-model/prefixes.ts";
import { SidebarFiltersProvider } from "./sidebarFilters.tsx";
import "./layout.css";

export function Layout() {
  const { prefixes } = useDataModel();
  const { pathname, search } = useLocation();
  const compact = compactPath(pathname, prefixes);
  if (compact !== pathname) return <Navigate to={`${compact}${search}`} replace />;
  return (
    <ContentLanguageProvider>
      <SidebarFiltersProvider>
        <GraphLensProvider>
          <Frame />
        </GraphLensProvider>
      </SidebarFiltersProvider>
    </ContentLanguageProvider>
  );
}

// The sidebar and the page beside it, for the side of the graph that is open (GraphLensProvider).
function Frame() {
  // Knowledge or Shapes: the page and the sidebar take its colour, see layout.css.
  // The start page, the named graph's own, has a colour of its own.
  // The sidebar and the start page's colour follow the side of the graph on screen, which follows
  // what the graph is (its rdf:type, see useGraphTypes). A graph that is neither a data model nor a
  // data graph, such as a file that declares no kind, is neutral: it is not shown as a data model.
  const { lens } = useGraphLens();
  const { isDataModel, isVisualisations } = useGraphTypes();
  const atStart = useMatch("/");
  const editing = useMatch("/edit");
  const atGraph = useMatch(GRAPH_PATH);
  // A resource of a data graph, a concept say, in the data graph's colour.
  const resource = useMatch("/data/*");
  const perspective =
    usePerspective() ??
    (resource
      ? isVisualisations
        ? "visualisations"
        : "data-graph"
      : atStart || editing || atGraph
        ? lens === "data"
          ? isVisualisations
            ? "visualisations"
            : "data-graph"
          : isDataModel
            ? "named-graph"
            : "plain"
        : undefined);
  // Hidden for more room for the page, as last left in this browser. It stays rendered, as it was.
  const [collapsed, setCollapsed] = useStored("st-sidebar-collapsed", parseCollapsed, String);
  // The panel over the page on a narrow screen (PanelButtons), until another page is opened, such as
  // the resource picked in it.
  const { key: page } = useLocation();
  const [opened, setOpened] = useState<{ panel?: Panel; page: string }>();
  const panel = opened?.page === page ? opened.panel : undefined;
  return (
    <div
      className="st-manager"
      data-perspective={perspective}
      // The graph's own page, its edit form included: the breadcrumb marks the graph, see layout.css.
      data-start={atStart || editing ? "" : undefined}
      data-sidebar={collapsed ? "collapsed" : undefined}
      data-panel={panel ?? "none"}
    >
      <PanelButtons
        lens={lens}
        resourceCount={
          lens === "data" && (
            <Suspense fallback={null}>
              <ResourceCount />
            </Suspense>
          )
        }
        clearFilters={
          lens === "data" && (
            <Suspense fallback={null}>
              <ClearFiltersButton />
            </Suspense>
          )
        }
        open={panel}
        onOpen={(panel) => setOpened({ panel, page })}
      />
      {lens === "data" ? (
        <DataSidebar onCollapse={() => setCollapsed(true)} />
      ) : (
        <Sidebar onCollapse={() => setCollapsed(true)} />
      )}
      {/* Hides the sidebar, and what opens it (layout.css). */}
      <Suspense fallback={null}>
        <Unlisted>
          <div className="st-manager__unlisted" hidden />
        </Unlisted>
      </Suspense>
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
      {/* On a narrow screen, where the graph's own page is all there is to see: what is in the graph. */}
      {atStart && (
        <div className="st-manager__start-browsing">
          <button
            type="button"
            className="st-button st-button--primary"
            onClick={() => setOpened({ panel: "sidebar", page })}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path d={listIcon} />
            </svg>
            <Localized id="start-browsing" />
          </button>
        </div>
      )}
      <AboutFlyOut />
    </div>
  );
}

const parseCollapsed = (stored: string | null) => stored === "true";
