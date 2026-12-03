import type { NamedNode } from "@rdfjs/types";
import type { ShaclRendererProps } from "@shapething/shacl-renderer";
import { use, useMemo } from "react";
import { InterfaceLanguageContext } from "../l10n/L10nProvider.tsx";
import { LanguagesContext } from "./termLabel.ts";
import { managerWidgets } from "./widgets.ts";
import { useClassLink } from "../owl/classLink.ts";

// A shapes graph (Turtle) and the root shape in it that a node is shown or edited through.
export type ShapeSource = { shapesGraph: string; nodeShape: NamedNode };

// What every renderer in the manager shares. The shape declares the well-known properties; every
// other predicate is generated into its st:missingPropertiesGroup.
export function useRendererProps({ shapesGraph, nodeShape }: ShapeSource) {
  const nodeShapes = useMemo(() => [nodeShape], [nodeShape]);
  return {
    shapesGraph,
    nodeShapes,
    ...useRendererSettings(),
  } satisfies Partial<ShaclRendererProps>;
}

// The settings without the shapes, for a renderer whose shapes come from elsewhere.
export function useRendererSettings() {
  const [language] = use(LanguagesContext);
  const interfaceLanguage = use(InterfaceLanguageContext);
  const resolveLink = useClassLink();
  return {
    // The renderer's widgets with the manager's own scoring rules on top, see widgets.ts.
    widgets: managerWidgets,
    enableMissingShapesGeneration: true,
    enableInterfaceLanguageSwitcher: false,
    // Show every translation side by side instead of one at a time behind a content language switcher.
    languageMode: "individual",
    // The data model's store already holds every import, loaded through the host's loadGraph.
    enableOwlImports: false,
    enableShPathInLabelTitle: false,
    // The shapes decide each property's widget and branch; the manager offers no switching.
    enableWidgetSwitching: false,
    enableLogicalBranchSwitching: false,
    // The manager's own interface language, so a form reads in the same language as around it.
    interfaceLanguage,
    // A class's IRI links to its page in the Knowledge perspective, see owl/classLink.ts.
    resolveLink,
    ...(language && { contentLanguage: language }),
  } satisfies Partial<ShaclRendererProps>;
}
