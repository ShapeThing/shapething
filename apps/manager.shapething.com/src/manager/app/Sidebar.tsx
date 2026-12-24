import { Localized } from "@fluent/react";
import { owl, sh } from "@shapething/shacl-renderer";
import { NavLink } from "react-router";
import type { Resource } from "../data-model/rdf.ts";
import { termToSegment } from "../data-model/segments.ts";
import {
  Suspense,
  use,
  useDeferredValue,
  useId,
  useState,
  type AnimationEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { hasDeprecated, matchesStatus } from "../data-model/deprecated.ts";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { hasShape } from "../data-model/fromOntology.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { useVocabularies, type Vocabularies } from "../data-model/vocabularies.ts";
import type { TreeNode } from "../data-model/tree.ts";
import { owlMeta } from "../owl/metaShapes.ts";
import { shaclMeta } from "../shacl/metaShapes.ts";
import { GraphLensTabs } from "./graphLens.tsx";
import { SidebarHeader } from "./NamedGraphPage.tsx";
import { CreateButton } from "./edit/CreateButton.tsx";
import {
  filterTree,
  markOf,
  sourceLabel,
  useNavigation,
  type Mark,
  type Navigation,
} from "./navigation/navigation.ts";
import { classPath, formPath, subjectPath } from "./paths.ts";
import { termTitle, useTermLabel } from "./termLabel.ts";
import { SidebarResizer } from "./SidebarResizer.tsx";
import { FilterSettingsButton } from "./FilterSettings.tsx";
import { vocabularyClass } from "./vocabulary.ts";
import {
  filterRows,
  useFilters,
  type SidebarSettings,
  type Toggle,
  type Toggles,
} from "./sidebarFilters.tsx";
import { DataModelGraph } from "./graph/DataModelGraph.tsx";
import { SaveButton } from "./SaveButton.tsx";
import { useStored } from "./storage.ts";
import { ExpansionButtons, ExpansionContext, Tree, useExpansion, type Expansion } from "./Tree.tsx";

// The sidebar's two views of what the filters leave: the class and shape tree, and a graph.
export type View = "hierarchy" | "graph";
export const views: { value: View; label: string }[] = [
  { value: "hierarchy", label: "sidebar-view-hierarchy" },
  { value: "graph", label: "sidebar-view-graph" },
];

const asIs = (value: string) => value;

// A choice among `values` kept per browser and data model, `values[0]` until one is made.
export function useStoredChoice<T extends string>(
  name: string,
  values: readonly T[],
): [T, (value: T) => void] {
  return useStored<T>(
    name,
    (stored) => values.find((known) => known === stored) ?? values[0]!,
    asIs,
  );
}

export const viewValues = ["hierarchy", "graph"] as const;
export const expansionValues = ["collapsed", "expanded"] as const;

type Chip = { value: Toggle; label: string };

// One row of chips for what something is, one for where it comes from. Labels are message ids, a
// chip's with its .title.
const chipRows: { label: string; chips: Chip[] }[] = [
  {
    label: "sidebar-show",
    chips: [
      { value: "owl", label: "sidebar-chip-knowledge" },
      { value: "shacl", label: "sidebar-chip-shapes" },
    ],
  },
  {
    label: "sidebar-from",
    chips: [
      { value: "managed", label: "sidebar-chip-managed" },
      { value: "imported", label: "sidebar-chip-imported" },
    ],
  },
];

// Current and deprecated terms; the row is only there when something is deprecated.
const statusRow: { label: string; chips: Chip[] } = {
  label: "sidebar-status",
  chips: [
    { value: "current", label: "sidebar-chip-current" },
    { value: "deprecated", label: "sidebar-chip-deprecated" },
  ],
};

// Classes with a shape targeting them and those without, when the data model has both.
const profileRow: { label: string; chips: Chip[] } = {
  label: "sidebar-profile",
  chips: [
    { value: "shaped", label: "sidebar-chip-shaped" },
    { value: "unshaped", label: "sidebar-chip-unshaped" },
  ],
};

// The Status chip row, for the sidebar and a class's property list: the same toggles for both.
export function StatusChips() {
  const { toggles, setToggles } = useFilters();
  const id = useId();
  const toggle = (key: Toggle) => setToggles((current) => ({ ...current, [key]: !current[key] }));
  const toggleAll = (keys: Toggle[]) =>
    setToggles((current) => {
      const on = !keys.every((key) => current[key]);
      return { ...current, ...Object.fromEntries(keys.map((key) => [key, on])) };
    });
  return (
    <ChipRow id={id} row={statusRow} toggles={toggles} onToggle={toggle} onToggleAll={toggleAll} />
  );
}

// The chip rows of a class's property list, built like the sidebar's but with the list's own
// toggles and settings (its FiltersScope), each where those settings show it: From, Profile (for a data model with shapes), Import, Prefix,
// and Status when a property is deprecated. Not Show: every row is a property. `trees`: the
// properties, own and inherited, with their origin and source (see placed).
export function PropertyFilterChips({ trees }: { trees: TreeNode[] }) {
  const { toggles, setToggles, settings } = useFilters();
  const vocabularies = useVocabularies();
  const dataModel = useDataModel();
  const id = useId();
  const toggle = (key: Toggle) => setToggles((current) => ({ ...current, [key]: !current[key] }));
  const toggleAll = (keys: Toggle[]) =>
    setToggles((current) => {
      const on = !keys.every((key) => current[key]);
      return { ...current, ...Object.fromEntries(keys.map((key) => [key, on])) };
    });
  const shown = matchesOrigin(toggles);
  const rows = [
    settings.from && chipRows[1],
    vocabularies.shacl && settings.profile && profileRow,
    settings.status && hasDeprecated(dataModel, filterTree(trees, shown)) && statusRow,
  ].filter((row) => !!row);
  // In the sidebar's order: Import and Prefix before Status.
  const status = rows.at(-1) === statusRow ? rows.pop() : undefined;
  const chipRow = (row: (typeof chipRows)[number]) => (
    <ChipRow
      key={row.label}
      id={`${id}-${row.label}`}
      row={row}
      toggles={toggles}
      onToggle={toggle}
      onToggleAll={toggleAll}
    />
  );
  return (
    <>
      {rows.map(chipRow)}
      {settings.imports && <ImportChips trees={trees} shown={shown} />}
      {settings.prefixes && <PrefixChips trees={trees} shown={shown} />}
      {status && chipRow(status)}
    </>
  );
}

// Whether a class's property list shows a property, by the chips above it: From, Import and
// Prefix, as in the sidebar (an import or prefix only counts while it has a chip). Status and
// Profile the list checks itself.
export function usePropertyFilter(trees: TreeNode[]): {
  filtering: boolean;
  matches: (node: TreeNode) => boolean;
} {
  const { toggles, hidden } = useFilters();
  const dataModel = useDataModel();
  const shown = matchesOrigin(toggles);
  const hiddenPrefix = hiddenInUse(hidden.prefixes, () => prefixesInUse(trees, shown, dataModel));
  const hiddenImport = hiddenInUse(hidden.imports, () => [
    ...importsInUse(trees, shown, dataModel).keys(),
  ]);
  return {
    filtering:
      !toggles.managed || !toggles.imported || hiddenPrefix.size > 0 || hiddenImport.size > 0,
    matches: (node) =>
      shown(node) &&
      (hiddenPrefix.size === 0 || !hiddenPrefix.has(prefixOf(node, dataModel))) &&
      (!node.source || !hiddenImport.has(node.source.value)),
  };
}

// Only when the tree has deprecated terms to show or hide.
function SidebarStatusChips({ toggles }: { toggles: Toggles }) {
  const navigation = useNavigation();
  const dataModel = useDataModel();
  const trees = [navigation.classes, navigation.shapesWithoutClass, navigation.anonymousClasses];
  const shown = (node: TreeNode) => matchesOrigin(toggles)(node) && matchesKind(toggles)(node);
  return trees.some((nodes) => hasDeprecated(dataModel, filterTree(nodes, shown))) ? (
    <StatusChips />
  ) : null;
}

// A class that is its own shape is both, and shows with either on.
const kindsOf = (node: TreeNode): ("owl" | "shacl")[] =>
  node.kind !== "class" ? ["shacl"] : node.alsoShape ? ["owl", "shacl"] : ["owl"];

// A class only a shape refers to isn't the data model's own, so it goes with the imports.
const matchesOrigin = (toggles: Toggles) => (node: TreeNode) =>
  node.origin === "managed" ? toggles.managed : toggles.imported;

const matchesKind = (toggles: Toggles) => (node: TreeNode) =>
  kindsOf(node).some((kind) => toggles[kind]);

// What the data model is not stays off, whatever was last chosen. With only one kind there are no
// chips to choose with, so that kind is on.
function available(toggles: Toggles, vocabularies: Vocabularies): Toggles {
  if (!vocabularies.owl || !vocabularies.shacl) return { ...toggles, ...vocabularies };
  return toggles;
}

type HiddenPrefixes = string[];
type HiddenImports = string[];

// An IRI in none of the prefixes' namespaces; no alias contains a "#".
const OTHER = "#";

// Every tree of the sidebar. Property groups are on a shape's Properties tab instead.
const navigationTrees = (navigation: Navigation): TreeNode[] => [
  ...navigation.classes,
  ...navigation.shapesWithoutClass,
  ...navigation.anonymousClasses,
];

// What the From and Show chips leave of a tree's rows.
const shownBy = (toggles: Toggles) => (node: TreeNode) =>
  matchesOrigin(toggles)(node) && matchesKind(toggles)(node);

// The imports of what the other chips show, by graph IRI, with their label, sorted by label.
function importsInUse(
  trees: TreeNode[],
  shown: (node: TreeNode) => boolean,
  dataModel: DataModel,
): Map<string, string> {
  const used = new Map<string, string>();
  const walk = (nodes: TreeNode[]) => {
    for (const node of nodes) {
      if (node.source && shown(node)) {
        used.set(node.source.value, sourceLabel(node.source, dataModel.prefixes));
      }
      walk(node.children);
    }
  };
  walk(trees);
  return new Map([...used].sort(([, a], [, b]) => a.localeCompare(b)));
}

// The prefix chip a node goes with: the key of its row's mark, OTHER without one.
export const prefixOf = (node: TreeNode, dataModel: DataModel): string =>
  markOf(node.term, node, dataModel)?.key ?? OTHER;

// The prefixes of what the other chips show, sorted, the IRIs in none of them last.
function prefixesInUse(
  trees: TreeNode[],
  shown: (node: TreeNode) => boolean,
  dataModel: DataModel,
): string[] {
  return [...marksInUse(trees, shown, dataModel).keys()];
}

// The marks of what the other chips show by key, sorted by label, the rows without one (OTHER) last.
function marksInUse(
  trees: TreeNode[],
  shown: (node: TreeNode) => boolean,
  dataModel: DataModel,
): Map<string, Mark | undefined> {
  const used = new Map<string, Mark | undefined>();
  const walk = (nodes: TreeNode[]) => {
    for (const node of nodes) {
      if (shown(node)) {
        const mark = markOf(node.term, node, dataModel);
        used.set(mark?.key ?? OTHER, mark);
      }
      walk(node.children);
    }
  };
  walk(trees);
  const marks = [...used.values()]
    .filter((mark) => mark !== undefined)
    .sort((a, b) => a.label.localeCompare(b.label));
  return new Map([
    ...marks.map((mark) => [mark.key, mark] as const),
    ...(used.has(OTHER) ? [[OTHER, undefined] as const] : []),
  ]);
}

// The prefixes (or imports) hidden among those in use. With one prefix there are no chips to choose with.
// `inUse` only runs when something is hidden: it walks every row (RDA's run to tens of thousands).
function hiddenInUse(hidden: string[], inUse: () => string[]): Set<string> {
  if (hidden.length === 0) return new Set();
  const used = inUse();
  return new Set(used.length < 2 ? [] : used.filter((item) => hidden.includes(item)));
}

// One tree for classes and shapes, from the data model and its imports together. Where something
// comes from is a marker on its row and a filter, not a separate tab.
// `onCollapse`: hides the sidebar, for more room for the page (Layout).
export function Sidebar({ onCollapse }: { onCollapse: () => void }) {
  const vocabularies = useVocabularies();
  const { toggles, setToggles, settings, hidden } = useFilters();
  const toggle = (key: Toggle) => setToggles((current) => ({ ...current, [key]: !current[key] }));
  // A row's label: all its chips on, or off when they all are on already.
  const toggleAll = (keys: Toggle[]) =>
    setToggles((current) => {
      const on = !keys.every((key) => current[key]);
      return { ...current, ...Object.fromEntries(keys.map((key) => [key, on])) };
    });
  const [text, setText] = useState("");
  // A search field the settings hide doesn't filter either.
  const query = useDeferredValue(text.trim().toLowerCase());
  // Held here, so Expand all and Collapse all sit beside the tabs, out of the scrolling tree.
  const { expansion: treeExpansion, expand: expandTree } = useExpansion(query);
  const shown = available(toggles, vocabularies);
  const [storedView, setView] = useStoredChoice("st-sidebar-view", viewValues);
  // Without the Graph tab (see SidebarSettings), only the hierarchy.
  const view: View = settings.graph ? storedView : "hierarchy";
  // The graph over the main page as well; only in the Graph view.
  const [expansion, setExpansion] = useStoredChoice("st-sidebar-graph", expansionValues);
  const expanded = expansion === "expanded";
  // Collapsing or expanding, the graph lies over the page at its full width while a clip edge moves
  // between the sidebar's width and the page's (layout.css). Collapsing, the page is there at once;
  // expanding, the graph takes its place when it covers it.
  const [moving, setMoving] = useState<"collapse" | "expand">();
  const expandGraph = (to: "expanded" | "collapsed") => {
    if (to === "collapsed") setExpansion("collapsed");
    setMoving(to === "expanded" ? "expand" : "collapse");
  };
  const moved = (event: AnimationEvent) => {
    if (event.target !== event.currentTarget) return;
    if (moving === "expand") setExpansion("expanded");
    setMoving(undefined);
  };
  // A class or shape clicked in the expanded graph opens its page: the graph steps aside for it.
  const collapseOnOpen = (event: MouseEvent) => {
    if (expanded && (event.target as Element).closest(".st-graph__node a")) {
      expandGraph("collapsed");
    }
  };
  const id = useId();
  const filters = {
    toggles: shown,
    hiddenPrefixes: hidden.prefixes,
    hiddenImports: hidden.imports,
    vocabularies,
    query,
  };
  const loading = (
    <p>
      <Localized id="data-model-loading" />
    </p>
  );

  return (
    <aside
      className={[
        "st-manager__sidebar",
        view === "graph" && expanded && "is-graph-expanded",
        view === "graph" && moving && `is-graph-moving is-graph-moving--${moving}`,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {/* One block over the expanded graph, its width still to drag; otherwise not a box at all. */}
      <div className="st-manager__sidebar-top">
        <SidebarHeader />
        <GraphLensTabs />
        <div className="st-manager__filter">
          {/* The search field, then the button that sets which filters the sidebar shows, then the one
              that hides the sidebar. */}
          <div className="st-manager__filter-search">
            <Localized id="sidebar-filter" attrs={{ placeholder: true, "aria-label": true }}>
              <input
                type="search"
                className="st-manager__filter-input"
                value={text}
                onChange={(event) => setText(event.target.value)}
              />
            </Localized>
            <FilterSettingsButton
              label="sidebar-settings-button"
              description="sidebar-settings-description"
              filters={filterRows}
              views={["graph"]}
            />
            <Localized id="sidebar-collapse" attrs={{ "aria-label": true, title: true }}>
              <button
                type="button"
                className="st-manager__icon-button st-manager__sidebar-collapse"
                aria-expanded="true"
                onClick={onCollapse}
              >
                <SidebarIcon />
              </button>
            </Localized>
          </div>
          <Chips
            toggles={toggles}
            onToggle={toggle}
            onToggleAll={toggleAll}
            vocabularies={vocabularies}
            settings={settings}
          >
            {/* The imports and prefixes come with the tree: until it is there, their rows are too. */}
            <Suspense fallback={null}>
              {settings.imports && <SidebarImportChips toggles={shown} />}
              {settings.prefixes && <SidebarPrefixChips toggles={shown} />}
              {settings.status && <SidebarStatusChips toggles={shown} />}
            </Suspense>
          </Chips>
        </div>
        <div className="st-manager__sidebar-tabs">
          {/* Hierarchy alone is no choice: no tabs then. */}
          {settings.graph && (
            <nav className="st-section__tabs" role="tablist">
              {views.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  id={`${id}-${value}`}
                  aria-controls={`${id}-panel`}
                  aria-selected={view === value}
                  onClick={() => setView(value)}
                >
                  <Localized id={label} />
                </button>
              ))}
            </nav>
          )}
          <div className="st-manager__sidebar-tools">
            {view === "hierarchy" && <ExpansionButtons expand={expandTree} />}
          </div>
        </div>
        <SidebarResizer />
      </div>
      {view === "hierarchy" ? (
        <div
          id={`${id}-panel`}
          role={settings.graph ? "tabpanel" : undefined}
          aria-labelledby={settings.graph ? `${id}-${view}` : undefined}
          className="st-manager__sidebar-content"
        >
          <Suspense fallback={loading}>
            <Sections {...filters} expansion={treeExpansion} />
          </Suspense>
        </div>
      ) : (
        <div
          id={`${id}-panel`}
          role="tabpanel"
          aria-labelledby={`${id}-${view}`}
          className="st-manager__graph-panel"
          onClickCapture={collapseOnOpen}
          onAnimationEnd={moved}
        >
          <Suspense fallback={loading}>
            <SidebarGraph {...filters} moving={!!moving} />
          </Suspense>
          {/* The page, with its save button, is hidden behind the expanded graph: the graph has it. */}
          {expanded && !moving && (
            <div className="st-manager__graph-save">
              <SaveButton />
            </div>
          )}
          <Localized
            id={expanded ? "graph-collapse" : "graph-expand"}
            attrs={{ title: true, "aria-label": true }}
          >
            <button
              type="button"
              className="st-manager__icon-button st-manager__graph-expand"
              aria-expanded={expanded}
              onClick={() => expandGraph(expanded ? "collapsed" : "expanded")}
            >
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <path d={expanded ? "M15 6l-6 6l6 6" : "M9 6l6 6l-6 6"} />
              </svg>
            </button>
          </Localized>
        </div>
      )}
    </aside>
  );
}

// The rows the settings show. What kind and the profile only for a data model that is both: one
// kind alone needs no chips.
function Chips({
  toggles,
  onToggle,
  onToggleAll,
  vocabularies,
  settings,
  children,
}: {
  toggles: Toggles;
  onToggle: (key: Toggle) => void;
  onToggleAll: (keys: Toggle[]) => void;
  vocabularies: Vocabularies;
  settings: SidebarSettings;
  children?: ReactNode;
}) {
  const id = useId();
  const both = vocabularies.owl && vocabularies.shacl;
  const rows = [
    both && settings.show && chipRows[0],
    settings.from && chipRows[1],
    both && settings.profile && profileRow,
  ].filter((row) => !!row);
  return (
    <div className="st-manager__filter-rows">
      {rows.map((row) => (
        <ChipRow
          key={row.label}
          id={`${id}-${row.label}`}
          row={row}
          toggles={toggles}
          onToggle={onToggle}
          onToggleAll={onToggleAll}
        />
      ))}
      {children}
    </div>
  );
}

// One chip per import of what the tree shows, named like its file, its IRI as its title. With one
// import there is nothing to choose.
function SidebarImportChips({ toggles }: { toggles: Toggles }) {
  return <ImportChips trees={navigationTrees(useNavigation())} shown={shownBy(toggles)} />;
}

// `shown`: the rows the other chips leave, whose imports get a chip.
function ImportChips({ trees, shown }: { trees: TreeNode[]; shown: (node: TreeNode) => boolean }) {
  const id = useId();
  const dataModel = useDataModel();
  const { hidden: allHidden, toggleHidden, toggleAllHidden } = useFilters();
  const hidden = allHidden.imports;
  const onToggle = (graph: string) => toggleHidden("imports", graph);
  const onToggleAll = (graphs: string[]) => toggleAllHidden("imports", graphs);
  const inUse = importsInUse(trees, shown, dataModel);
  if (inUse.size < 2) return null;

  return (
    <>
      <ToggleAllLabel
        id={id}
        label="sidebar-import"
        onClick={() => onToggleAll([...inUse.keys()])}
      />
      <OneRowChips labelledBy={id}>
        {[...inUse].map(([graph, label]) => (
          <button
            key={graph}
            type="button"
            title={graph}
            aria-pressed={!hidden.includes(graph)}
            onClick={() => onToggle(graph)}
          >
            {label}
          </button>
        ))}
      </OneRowChips>
    </>
  );
}

// A row's label that turns all its chips on, or off when they all are on already.
function ToggleAllLabel({
  id,
  label,
  onClick,
}: {
  id: string;
  label: string;
  onClick: () => void;
}) {
  return (
    <Localized id="sidebar-toggle-all" attrs={{ title: true }}>
      <button
        type="button"
        id={id}
        className="st-manager__filter-label st-manager__filter-label--button"
        onClick={onClick}
      >
        <Localized id={label} />
      </button>
    </Localized>
  );
}

// Chips that keep to one row, scrolling sideways; when they don't fit, a button at its end
// (shown by CSS, which knows when the row scrolls) lets them wrap onto as many rows as they need.
function OneRowChips({ labelledBy, children }: { labelledBy: string; children: ReactNode }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div
      className={`st-manager__filter-chips st-manager__filter-chips--one-row${expanded ? " is-expanded" : ""}`}
      role="group"
      aria-labelledby={labelledBy}
    >
      {children}
      <span className="st-manager__chips-more">
        <Localized
          id={expanded ? "sidebar-chips-collapse" : "sidebar-chips-expand"}
          attrs={{ title: true, "aria-label": true }}
        >
          <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
              <path d="M6 9l6 6l6 -6" />
            </svg>
          </button>
        </Localized>
      </span>
    </div>
  );
}

// One chip per prefix of what the tree shows, its namespace as its title. A row with a single
// prefix has nothing to choose and is left out.
function SidebarPrefixChips({ toggles }: { toggles: Toggles }) {
  return <PrefixChips trees={navigationTrees(useNavigation())} shown={shownBy(toggles)} />;
}

// `shown`: the rows the other chips leave, whose prefixes get a chip.
function PrefixChips({ trees, shown }: { trees: TreeNode[]; shown: (node: TreeNode) => boolean }) {
  const id = useId();
  const dataModel = useDataModel();
  const { hidden: allHidden, toggleHidden, toggleAllHidden } = useFilters();
  const hidden = allHidden.prefixes;
  const onToggle = (alias: string) => toggleHidden("prefixes", alias);
  const onToggleAll = (aliases: string[]) => toggleAllHidden("prefixes", aliases);
  const inUse = marksInUse(trees, shown, dataModel);
  if (inUse.size < 2) return null;

  return (
    <>
      <ToggleAllLabel
        id={id}
        label="sidebar-prefix"
        onClick={() => onToggleAll([...inUse.keys()])}
      />
      <OneRowChips labelledBy={id}>
        {[...inUse].map(([key, mark]) =>
          mark ? (
            <button
              key={key}
              type="button"
              title={mark.title}
              aria-pressed={!hidden.includes(key)}
              onClick={() => onToggle(key)}
            >
              {mark.label}
            </button>
          ) : (
            <Localized key={key} id="sidebar-chip-other-prefix" attrs={{ title: true }}>
              <button
                type="button"
                aria-pressed={!hidden.includes(key)}
                onClick={() => onToggle(key)}
              />
            </Localized>
          ),
        )}
      </OneRowChips>
    </>
  );
}

function ChipRow({
  id,
  row,
  toggles,
  onToggle,
  onToggleAll,
}: {
  id: string;
  row: (typeof chipRows)[number];
  toggles: Toggles;
  onToggle: (key: Toggle) => void;
  onToggleAll: (keys: Toggle[]) => void;
}) {
  return (
    <>
      <ToggleAllLabel
        id={id}
        label={row.label}
        onClick={() => onToggleAll(row.chips.map((chip) => chip.value))}
      />
      <div className="st-manager__filter-chips" role="group" aria-labelledby={id}>
        {row.chips.map((chip) => (
          <Localized key={chip.value} id={chip.label} attrs={{ title: true }}>
            <button
              type="button"
              aria-pressed={toggles[chip.value]}
              className={
                chip.value === "owl" || chip.value === "shacl"
                  ? vocabularyClass(undefined, chip.value)
                  : undefined
              }
              onClick={() => onToggle(chip.value)}
            />
          </Localized>
        ))}
      </div>
    </>
  );
}

// The node's page, in the origin it is declared in. A class only a shape refers to has no page of
// its own in either; it opens with what the imports say about it. (An inert node isn't linked.)
const linkTo = (segment: string, node: TreeNode) => {
  const origin = node.origin ?? "imported";
  // A class that is its own shape opens as the shape: its tabs are what the row counts.
  if (node.alsoShape) return subjectPath(origin, "shape", segment);
  if (node.kind === "class") return classPath(origin, segment);
  return subjectPath(origin, node.kind ?? "shape", segment);
};

// Below a class's shapes: the form they make together for its instances (FormPage).
function formLink(node: TreeNode) {
  return node.kind === "class" ? <FormLink term={node.term} /> : null;
}

function FormLink({ term }: { term: Resource }) {
  const dataModel = useDataModel();
  return (
    <Localized id="form-link" attrs={{ title: true }}>
      <NavLink to={formPath(termToSegment(term, dataModel))} />
    </Localized>
  );
}

// ...and its row stays selected on the class's page as well.
const alsoActiveAt = (segment: string, node: TreeNode) =>
  node.alsoShape ? classPath(node.origin ?? "imported", segment) : undefined;

type Filters = {
  toggles: Toggles;
  hiddenPrefixes: HiddenPrefixes;
  hiddenImports: HiddenImports;
  vocabularies: Vocabularies;
  query: string;
};

// What the sidebar's filters leave of the navigation, for the tree and the graph alike, and whether
// any filter is on.
function useFilteredNavigation({
  toggles,
  hiddenPrefixes,
  hiddenImports,
  vocabularies,
  query,
}: Filters) {
  const navigation = useNavigation();
  const dataModel = useDataModel();
  const termLabel = useTermLabel();
  const trees = navigationTrees(navigation);
  const hidden = hiddenInUse(hiddenPrefixes, () =>
    prefixesInUse(trees, shownBy(toggles), dataModel),
  );
  const matchesPrefix = (node: TreeNode) =>
    hidden.size === 0 || !hidden.has(prefixOf(node, dataModel));
  const hiddenImport = hiddenInUse(hiddenImports, () => [
    ...importsInUse(trees, shownBy(toggles), dataModel).keys(),
  ]);
  // What comes from no import, such as the data model's own, is not filtered by one.
  const matchesImport = (node: TreeNode) => !node.source || !hiddenImport.has(node.source.value);

  // Only where the data model has both. A shape goes with the classes that have one, so the
  // shapes under a class don't keep it in view when those are off.
  const filterShaped =
    vocabularies.owl && vocabularies.shacl && !(toggles.shaped && toggles.unshaped);
  const matchesShaped = (node: TreeNode) =>
    !filterShaped ||
    toggles[
      node.kind !== "class" || node.alsoShape || hasShape(dataModel, node.term)
        ? "shaped"
        : "unshaped"
    ];

  const matches = (node: TreeNode) =>
    matchesOrigin(toggles)(node) &&
    matchesKind(toggles)(node) &&
    matchesShaped(node) &&
    matchesPrefix(node) &&
    matchesImport(node) &&
    matchesStatus(dataModel, toggles, node.term) &&
    (!query ||
      termLabel(node.term).toLowerCase().includes(query) ||
      termTitle(node.term, dataModel).toLowerCase().includes(query));
  // Leaving out what the data model is not isn't a filter the user set.
  const filtering =
    !toggles.managed ||
    !toggles.imported ||
    toggles.owl !== vocabularies.owl ||
    toggles.shacl !== vocabularies.shacl ||
    hidden.size > 0 ||
    hiddenImport.size > 0 ||
    filterShaped ||
    !toggles.current ||
    !!query;
  // Hiding deprecated terms, on by default, isn't counted as a filter either: it would open every
  // collapsed section. Hiding the current ones is.
  const filterStatus = !toggles.current || !toggles.deprecated;
  const filter = (nodes: TreeNode[]) =>
    filtering || filterStatus ? filterTree(nodes, matches) : nodes;

  const classes = filter(navigation.classes);
  const shapesWithoutClass = filter(navigation.shapesWithoutClass);
  const anonymousClasses = filter(navigation.anonymousClasses);
  const empty = [classes, shapesWithoutClass, anonymousClasses].every(
    (nodes) => nodes.length === 0,
  );
  return { classes, shapesWithoutClass, anonymousClasses, empty, filtering };
}

// The classes and shapes as a graph.
function SidebarGraph({ moving, ...filters }: Filters & { moving: boolean }) {
  const { classes, shapesWithoutClass, anonymousClasses } = useFilteredNavigation(filters);
  const navigation = useNavigation();
  return (
    <DataModelGraph
      trees={[classes, shapesWithoutClass, anonymousClasses]}
      allTrees={[navigation.classes, navigation.shapesWithoutClass, navigation.anonymousClasses]}
      propertyTargets={filters.toggles.owl && filters.toggles.shacl}
      moving={moving}
      linkTo={linkTo}
      alsoActiveAt={alsoActiveAt}
    />
  );
}

function Sections({ expansion, ...filters }: Filters & { expansion: Expansion }) {
  const { toggles } = filters;
  const { classes, shapesWithoutClass, anonymousClasses, empty, filtering } =
    useFilteredNavigation(filters);

  return (
    <ExpansionContext value={expansion}>
      <section>
        <header className="st-manager__section-header">
          <h3>
            <Localized
              id={
                toggles.owl && !toggles.shacl
                  ? "sidebar-classes"
                  : toggles.shacl && !toggles.owl
                    ? "sidebar-shapes"
                    : "sidebar-classes-and-shapes"
              }
            />
          </h3>
          <div className="st-manager__section-actions">
            <CreateButton
              types={[
                ...(toggles.owl
                  ? [
                      {
                        ...owlMeta.class.edit,
                        label: "new-class",
                        name: "kind-class",
                        description: "new-class-description",
                        kind: "class",
                        type: owl("Class"),
                        path: "/knowledge/managed/new",
                        back: "/",
                        to: (segment: string) => classPath("managed", segment),
                      },
                    ]
                  : []),
                ...(toggles.shacl
                  ? [
                      {
                        ...shaclMeta.shape.edit,
                        label: "new-shape",
                        name: "kind-shape",
                        description: "new-shape-description",
                        kind: "shape",
                        type: sh("NodeShape"),
                        path: "/shapes/managed/new/shape",
                        back: "/",
                        to: (segment: string) => subjectPath("managed", "shape", segment),
                      },
                    ]
                  : []),
              ]}
            />
          </div>
        </header>
        {empty && filtering ? (
          <p>
            <Localized id="sidebar-no-match" />
          </p>
        ) : classes.length ? (
          <Tree nodes={classes} linkTo={linkTo} alsoActiveAt={alsoActiveAt} bundleLink={formLink} />
        ) : (
          !filtering && (
            <p>
              <Localized id="sidebar-no-classes" />
            </p>
          )
        )}
      </section>
      <Section
        title="sidebar-shapes-without-class"
        nodes={shapesWithoutClass}
        filtering={filtering}
      />
      <Section title="sidebar-anonymous-classes" nodes={anonymousClasses} filtering={filtering} />
    </ExpansionContext>
  );
}

const hasManaged = (nodes: TreeNode[]): boolean =>
  nodes.some((node) => node.origin === "managed" || hasManaged(node.children));

// A secondary section (its title a message id): it starts collapsed, unless the data model has something of its own in
// it or a filter is on. After that it opens and closes by hand, and with Expand all, Collapse all and the search, as
// the trees do (see Expansion). Without anything to show and nothing to create, it is left out.
function Section({
  title,
  nodes,
  filtering,
  action,
}: {
  title: string;
  nodes: TreeNode[];
  filtering: boolean;
  action?: ReactNode;
}) {
  const expansion = use(ExpansionContext);
  const [open, setOpen] = useState(() => filtering || hasManaged(nodes));
  const [generation, setGeneration] = useState(expansion.generation);
  if (expansion.generation !== generation) {
    setGeneration(expansion.generation);
    setOpen(expansion.open);
  }
  if (!nodes.length && (filtering || !action)) return null;

  return (
    <section>
      <details
        open={open}
        onToggle={(event) => setOpen(event.currentTarget.open)}
        className="st-manager__collapsible"
      >
        <summary className="st-manager__section-header">
          <h3>
            <Localized id={title} />{" "}
            <span className="st-manager__section-count">{nodes.length}</span>
          </h3>
          {action}
        </summary>
        <Tree nodes={nodes} linkTo={linkTo} />
      </details>
    </section>
  );
}

// A panel with its left column: the sidebar, on the button that hides it and the one that brings
// it back.
export function SidebarIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M4 6a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z" />
      <path d="M9 4v16" />
    </svg>
  );
}
