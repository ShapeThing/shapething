import type { NamedNode } from "@rdfjs/types";
import type { ShaclRendererProps } from "@shapething/shacl-renderer";
import { use, useMemo } from "react";
import { InterfaceLanguageContext } from "../l10n/L10nProvider.tsx";
import { useContentLanguage } from "./contentLanguage.tsx";
import { LanguagesContext } from "./termLabel.ts";
import { managerWidgets } from "./widgets.ts";
import { CorsProxyContext } from "./corsProxy.ts";
import { useTermLink } from "../owl/classLink.ts";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { contextScheme } from "../hierarchy/contextScheme.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { ownLabel } from "./navigation/navigation.ts";

// A shapes graph (Turtle) and the root shape in it that a node is shown or edited through.
// Without a root shape, the renderer picks the shapes that target the node's classes, as for a
// resource of a data graph through its shapes graphs.
export type ShapeSource = {
  shapesGraph: ShaclRendererProps["shapesGraph"];
  nodeShape?: NamedNode;
  // A node edited through these shapes keeps its type: the form shows it, not editable.
  fixedType?: boolean;
};

// What every renderer in the manager shares. The shape declares the well-known properties; every
// other predicate is generated into its st:missingPropertiesGroup.
export function useRendererProps({ shapesGraph, nodeShape }: ShapeSource) {
  const nodeShapes = useMemo(() => (nodeShape ? [nodeShape] : undefined), [nodeShape]);
  return {
    shapesGraph,
    ...(nodeShapes && { nodeShapes }),
    ...useRendererSettings(),
  } satisfies Partial<ShaclRendererProps>;
}

// The settings without the shapes, for a renderer whose shapes come from elsewhere.
export function useRendererSettings() {
  const { language } = useContentLanguage();
  const [preferred] = use(LanguagesContext);
  const interfaceLanguage = use(InterfaceLanguageContext);
  const resolveLink = useTermLink();
  const sourcePrefixes = useSourcePrefixes();
  const corsProxyUrl = use(CorsProxyContext);
  // A data graph that holds exactly one concept scheme: its skos:inScheme chip only repeats the
  // context, so every value display leaves it out (see contextScheme).
  const scheme = contextScheme(useDataModel());
  return {
    // The renderer's widgets with the manager's own scoring rules on top, see widgets.ts.
    widgets: managerWidgets,
    enableMissingShapesGeneration: true,
    enableInterfaceLanguageSwitcher: false,
    // The toolbar's content language (contentLanguage.tsx): one translation at a time, without the
    // form's own switcher, or every translation side by side for "All languages".
    languageMode: language === "all" ? "individual" : "switcher",
    enableContentLanguageSwitcher: false,
    // The data model's store already holds every import, loaded through the host's loadGraph.
    enableOwlImports: false,
    ...(corsProxyUrl && { corsProxyUrl }),
    enableShPathInLabelTitle: false,
    // The shapes decide each property's widget and branch; the manager offers no switching.
    enableWidgetSwitching: false,
    enableLogicalBranchSwitching: false,
    // The manager's own interface language, so a form reads in the same language as around it.
    interfaceLanguage,
    // A class's or property's IRI links to its page in the Knowledge perspective, or to what
    // explains it, see owl/classLink.ts.
    resolveLink,
    // The renderer reads prefixes from Turtle text, and gets parsed stores: these are the ones a
    // typed "abc:Thing" expands with and an IRI is shown prefixed by.
    sourcePrefixes,
    // For "All languages", the preferred one, which then lists first.
    ...((language !== "all" ? language : preferred) && {
      contentLanguage: language !== "all" ? language : preferred,
    }),
    ...(scheme && { hiddenClassifications: [scheme] }),
  } satisfies Partial<ShaclRendererProps>;
}

// The data model's prefixes, and its preferred prefix for its own namespace (the one new nodes
// are minted in) when the data model doesn't declare that alias itself.
export function sourcePrefixes(dataModel: DataModel): Record<string, string> {
  const own = ownLabel(dataModel);
  const iri = dataModel.dataModelIRI.value;
  const namespace = /[#/]$/.test(iri) ? iri : `${iri}#`;
  return own && !Object.hasOwn(dataModel.prefixes, own)
    ? { ...dataModel.prefixes, [own]: namespace }
    : dataModel.prefixes;
}

// sourcePrefixes() kept the same object while its entries stay the same, so the form doesn't
// rebuild on every render.
function useSourcePrefixes(): Record<string, string> {
  const key = JSON.stringify(sourcePrefixes(useDataModel()));
  return useMemo(() => JSON.parse(key) as Record<string, string>, [key]);
}
