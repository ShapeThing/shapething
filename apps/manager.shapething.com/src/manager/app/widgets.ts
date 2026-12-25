import { defaultWidgets, type Widgets } from "@shapething/shacl-renderer";
import { st } from "../hierarchy/roles.ts";
import { seriesEditorMeta } from "../visualisations/SeriesEditor.tsx";
import TableEditor from "../visualisations/TableEditor.tsx";
import VisualisationEditor from "../visualisations/VisualisationEditor.tsx";
import scoring from "./scoring.ttl?raw";

// The renderer's widgets with the manager's own scoring rules on top (scoring.ttl). A rule reaches
// the scoring graph through a registry entry, so it rides along on a second entry for the
// DetailsViewer it scores; widget lookup by IRI finds the first entry, the same component. One
// module-level object: the renderer caches the scoring graph built from it by its identity.
export const managerWidgets: Widgets = {
  ...defaultWidgets,
  editors: {
    ...defaultWidgets.editors,
    // Only for the shapes of visualisations, which name them (visualisations.ttl).
    VisualisationEditor: {
      widget: st("VisualisationEditor"),
      Component: VisualisationEditor,
      meta: seriesEditorMeta,
    },
    TableEditor: {
      widget: st("TableEditor"),
      Component: TableEditor,
      meta: seriesEditorMeta,
    },
  },
  viewers: {
    ...defaultWidgets.viewers,
    ManagerScoring: { ...defaultWidgets.viewers.DetailsViewer, scoringGraph: scoring },
  },
};
