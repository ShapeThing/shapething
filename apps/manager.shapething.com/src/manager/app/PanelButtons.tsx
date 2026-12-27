import { Localized } from "@fluent/react";
import type { ReactNode } from "react";

import type { GraphLens } from "./graphTypes.ts";

// The filters' column, or the sidebar.
export type Panel = "filters" | "sidebar";

type PanelEntry = { panel: Panel; label: string; icon: string };

export const listIcon = "M9 6h11M9 12h11M9 18h11M5 6v.01M5 12v.01M5 18v.01";

const panels: Record<GraphLens, PanelEntry[]> = {
  data: [
    {
      panel: "filters",
      label: "facets-title",
      icon: "M4 4h16v2.172a2 2 0 0 1 -.586 1.414l-4.414 4.414v7l-6 2v-8.5l-4.48 -4.928a2 2 0 0 1 -.52 -1.345v-2.227z",
    },
    { panel: "sidebar", label: "sidebar-resources", icon: listIcon },
  ],
  "data-model": [{ panel: "sidebar", label: "sidebar-view-hierarchy", icon: listIcon }],
};

type PanelButtonsProps = {
  lens: GraphLens;
  // How many resources there are, on their button.
  resourceCount?: ReactNode;
  // A button of its own at the end of the filters' button, while there are any (ClearFiltersButton).
  clearFilters?: ReactNode;
  open: Panel | undefined;
  onOpen: (panel: Panel | undefined) => void;
};

// On a narrow screen, where a data graph's filters and resources, or a data model's hierarchy, have
// no room beside the page: a button for each, which shows it over the page or puts it away. Not
// shown on a wider screen, nor is the filters' without filters (layout.css).
export function PanelButtons({
  lens,
  resourceCount,
  clearFilters,
  open,
  onOpen,
}: PanelButtonsProps) {
  return (
    <div className="st-manager__panel-buttons">
      {panels[lens].map(({ panel, label, icon }) => (
        <div key={panel} className="st-manager__panel-item" data-panel={panel}>
          <PanelButton
            panel={panel}
            label={label}
            icon={icon}
            count={panel === "sidebar" && resourceCount}
            open={open === panel}
            onClick={() => onOpen(open === panel ? undefined : panel)}
          />
          {panel === "filters" && clearFilters}
        </div>
      ))}
    </div>
  );
}

type PanelButtonProps = {
  panel?: Panel;
  // A message id.
  label: string;
  icon: string;
  count?: ReactNode;
  open: boolean;
  onClick: () => void;
};

export function PanelButton({ panel, label, icon, count, open, onClick }: PanelButtonProps) {
  return (
    <button
      type="button"
      className="st-manager__panel-button"
      data-panel={panel}
      aria-expanded={open}
      onClick={onClick}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path d={icon} />
      </svg>
      <Localized id={label} />
      {count}
    </button>
  );
}
