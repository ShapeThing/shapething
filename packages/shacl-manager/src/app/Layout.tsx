import { Aside } from "./Aside.tsx";
import { Breadcrumb } from "./Breadcrumb.tsx";
import { ContentLanguageProvider, ContentLanguageSelect } from "./contentLanguage.tsx";
import { KeepAliveOutlet } from "./KeepAliveOutlet.tsx";
import { usePerspective } from "./paths.ts";
import { SaveButton } from "./SaveButton.tsx";
import { Sidebar, SidebarIcon } from "./Sidebar.tsx";
import { useStored } from "./storage.ts";
import { Localized } from "@fluent/react";
import { useMatch } from "react-router";
import { SidebarFiltersProvider } from "./sidebarFilters.tsx";
import "./layout.css";

export function Layout() {
  // Knowledge or Shapes: the page and the sidebar take its colour, see layout.css.
  // The start page, the data model's own, has a colour of its own.
  const atStart = useMatch("/");
  const editing = useMatch("/edit");
  const perspective = usePerspective() ?? (atStart || editing ? "data-model" : undefined);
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
          <Sidebar onCollapse={() => setCollapsed(true)} />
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
          <Aside />
        </div>
      </SidebarFiltersProvider>
    </ContentLanguageProvider>
  );
}

const parseCollapsed = (stored: string | null) => stored === "true";
