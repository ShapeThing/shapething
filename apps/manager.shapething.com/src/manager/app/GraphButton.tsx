import { Localized } from "@fluent/react";
import { useLocation, useMatch, useNavigate } from "react-router";
import { GRAPH_PATH, NAMED_GRAPH_PATH } from "./paths.ts";

// Draws the sidebar's tree as a graph in place of the page (GraphPage); once more, and the page that was
// open is back.
export function GraphButton() {
  const atGraph = useMatch(GRAPH_PATH) !== null;
  const { pathname, search, state } = useLocation();
  const navigate = useNavigate();
  const left = (state as { left?: string } | null)?.left ?? NAMED_GRAPH_PATH;
  return (
    <Localized id="sidebar-graph" attrs={{ "aria-label": true, title: true }}>
      <button
        type="button"
        className="st-manager__icon-button"
        aria-pressed={atGraph}
        onClick={() =>
          void (atGraph
            ? navigate(left)
            : navigate(GRAPH_PATH, { state: { left: `${pathname}${search}` } }))
        }
      >
        {/* Boxes and the lines between them, as the graph draws them. */}
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <rect x="9" y="3" width="6" height="6" rx="1" />
          <rect x="3" y="15" width="6" height="6" rx="1" />
          <rect x="15" y="15" width="6" height="6" rx="1" />
          <path d="M12 9v3M6 15v-1a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v1" />
        </svg>
      </button>
    </Localized>
  );
}
