import { Localized } from "@fluent/react";
import { owl, sh } from "@shapething/shacl-renderer";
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
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { useVocabularies, type Vocabularies } from "../data-model/vocabularies.ts";
import type { TreeNode } from "../data-model/tree.ts";
import { owlMeta } from "../owl/metaShapes.ts";
import { shaclMeta } from "../shacl/metaShapes.ts";
import { DataModelHeader } from "./DataModelPage.tsx";
import { CreateButton } from "./edit/CreateButton.tsx";
import {
  filterTree,
  markOf,
  sourceLabel,
  useNavigation,
  type Mark,
  type Navigation,
} from "./navigation/navigation.ts";
import { classPath, subjectPath } from "./paths.ts";
import { termTitle, useTermLabel } from "./termLabel.ts";
import { SidebarResizer } from "./SidebarResizer.tsx";
import { vocabularyClass } from "./vocabulary.ts";
import { useSidebarFilters, type Toggle, type Toggles } from "./sidebarFilters.tsx";
import { DataModelGraph } from "./graph/DataModelGraph.tsx";
import { useStored } from "./storage.ts";
import { ExpansionButtons, ExpansionContext, Tree, useExpansion } from "./Tree.tsx";

// The sidebar's two views of what the filters leave: the class and shape tree, and a graph.
type View = "hierarchy" | "graph";
const views: { value: View; label: string }[] = [
  { value: "hierarchy", label: "sidebar-view-hierarchy" },
  { value: "graph", label: "sidebar-view-graph" },
];

const asIs = (value: string) => value;

// A choice among `values` kept per browser and data model, `values[0]` until one is made.
function useStoredChoice<T extends string>(
  name: string,
  values: readonly T[],
): [T, (value: T) => void] {
  return useStored<T>(
    name,
    (stored) => values.find((known) => known === stored) ?? values[0]!,
    asIs,
  );
}

const viewValues = ["hierarchy", "graph"] as const;
const expansionValues = ["collapsed", "expanded"] as const;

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

// The prefixes turned off, by mark key, and the imports turned off, by graph IRI: what isn't
// stored shows, so a new prefix or import starts on.
type HiddenPrefixes = string[];
type HiddenImports = string[];

// An IRI in none of the prefixes' namespaces; no alias contains a "#".
const OTHER = "#";

function parseHidden(raw: string | null): string[] {
  try {
    const stored: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(stored) ? stored.filter((item) => typeof item === "string") : [];
  } catch {
    return [];
  }
}

const serializeHidden = (hidden: string[]) => JSON.stringify(hidden);

// A list of hidden chips kept per browser and data model, a toggle for one of them, and one for all
// of them: all on when any is off, otherwise all off.
function useHidden(name: string): [string[], (item: string) => void, (items: string[]) => void] {
  const [hidden, setHidden] = useStored(name, parseHidden, serializeHidden);
  const toggle = (item: string) =>
    setHidden((current) =>
      current.includes(item) ? current.filter((other) => other !== item) : [...current, item],
    );
  const toggleAll = (items: string[]) =>
    setHidden((current) =>
      items.some((item) => current.includes(item))
        ? current.filter((item) => !items.includes(item))
        : [...new Set([...current, ...items])],
    );
  return [hidden, toggle, toggleAll];
}

// The imports of what the other chips show, by graph IRI, with their label, sorted by label.
function importsInUse(
  navigation: Navigation,
  toggles: Toggles,
  dataModel: DataModel,
): Map<string, string> {
  const shown = (node: TreeNode) => matchesOrigin(toggles)(node) && matchesKind(toggles)(node);
  const used = new Map<string, string>();
  const walk = (nodes: TreeNode[]) => {
    for (const node of nodes) {
      if (node.source && shown(node)) {
        used.set(node.source.value, sourceLabel(node.source, dataModel.prefixes));
      }
      walk(node.children);
    }
  };
  walk([
    ...navigation.classes,
    ...navigation.shapesWithoutClass,
    ...navigation.groups,
    ...navigation.anonymousClasses,
  ]);
  return new Map([...used].sort(([, a], [, b]) => a.localeCompare(b)));
}

// The prefix chip a node goes with: the key of its row's mark, OTHER without one.
const prefixOf = (node: TreeNode, dataModel: DataModel): string =>
  markOf(node.term, node, dataModel)?.key ?? OTHER;

// The prefixes of what the other chips show, sorted, the IRIs in none of them last.
function prefixesInUse(navigation: Navigation, toggles: Toggles, dataModel: DataModel): string[] {
  return [...marksInUse(navigation, toggles, dataModel).keys()];
}

// The marks of what the other chips show by key, sorted by label, the rows without one (OTHER) last.
function marksInUse(
  navigation: Navigation,
  toggles: Toggles,
  dataModel: DataModel,
): Map<string, Mark | undefined> {
  const shown = (node: TreeNode) => matchesOrigin(toggles)(node) && matchesKind(toggles)(node);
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
  walk([
    ...navigation.classes,
    ...navigation.shapesWithoutClass,
    ...navigation.groups,
    ...navigation.anonymousClasses,
  ]);
  const marks = [...used.values()]
    .filter((mark) => mark !== undefined)
    .sort((a, b) => a.label.localeCompare(b.label));
  return new Map([
    ...marks.map((mark) => [mark.key, mark] as const),
    ...(used.has(OTHER) ? [[OTHER, undefined] as const] : []),
  ]);
}

// The prefixes (or imports) hidden among those in use. With one prefix there are no chips to choose with.
function hiddenInUse(hidden: string[], inUse: string[]): Set<string> {
  return new Set(inUse.length < 2 ? [] : inUse.filter((item) => hidden.includes(item)));
}

// One tree for classes and shapes, from the data model and its imports together. Where something
// comes from is a marker on its row and a filter, not a separate tab.
export function Sidebar() {
  const vocabularies = useVocabularies();
  const { toggles, setToggles } = useSidebarFilters();
  const toggle = (key: Toggle) => setToggles((current) => ({ ...current, [key]: !current[key] }));
  // A row's label: all its chips on, or off when they all are on already.
  const toggleAll = (keys: Toggle[]) =>
    setToggles((current) => {
      const on = !keys.every((key) => current[key]);
      return { ...current, ...Object.fromEntries(keys.map((key) => [key, on])) };
    });
  const [hiddenPrefixes, togglePrefix, toggleAllPrefixes] = useHidden("st-sidebar-hidden-prefixes");
  const [hiddenImports, toggleImport, toggleAllImports] = useHidden("st-sidebar-hidden-imports");
  const [text, setText] = useState("");
  const query = useDeferredValue(text.trim().toLowerCase());
  const shown = available(toggles, vocabularies);
  const [view, setView] = useStoredChoice("st-sidebar-view", viewValues);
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
  const filters = { toggles: shown, hiddenPrefixes, hiddenImports, vocabularies, query };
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
        <DataModelHeader />
        <div className="st-manager__filter">
          <Localized id="sidebar-filter" attrs={{ placeholder: true, "aria-label": true }}>
            <input
              type="search"
              className="st-manager__filter-input"
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
          </Localized>
          <Chips
            toggles={toggles}
            onToggle={toggle}
            onToggleAll={toggleAll}
            vocabularies={vocabularies}
          >
            {/* The imports and prefixes come with the tree: until it is there, their rows are too. */}
            <Suspense fallback={null}>
              <ImportChips
                toggles={shown}
                hidden={hiddenImports}
                onToggle={toggleImport}
                onToggleAll={toggleAllImports}
              />
              <PrefixChips
                toggles={shown}
                hidden={hiddenPrefixes}
                onToggle={togglePrefix}
                onToggleAll={toggleAllPrefixes}
              />
            </Suspense>
          </Chips>
        </div>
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
        <SidebarResizer />
      </div>
      {view === "hierarchy" ? (
        <div
          id={`${id}-panel`}
          role="tabpanel"
          aria-labelledby={`${id}-${view}`}
          className="st-manager__sidebar-content"
        >
          <Suspense fallback={loading}>
            <Sections {...filters} />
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

// Only a choice between what the data model is: one kind alone needs no chips.
function Chips({
  toggles,
  onToggle,
  onToggleAll,
  vocabularies,
  children,
}: {
  toggles: Toggles;
  onToggle: (key: Toggle) => void;
  onToggleAll: (keys: Toggle[]) => void;
  vocabularies: Vocabularies;
  children?: ReactNode;
}) {
  const id = useId();
  const rows = vocabularies.owl && vocabularies.shacl ? chipRows : chipRows.slice(1);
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
function ImportChips({
  toggles,
  hidden,
  onToggle,
  onToggleAll,
}: {
  toggles: Toggles;
  hidden: HiddenImports;
  onToggle: (graph: string) => void;
  onToggleAll: (graphs: string[]) => void;
}) {
  const id = useId();
  const navigation = useNavigation();
  const dataModel = useDataModel();
  const inUse = importsInUse(navigation, toggles, dataModel);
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
function PrefixChips({
  toggles,
  hidden,
  onToggle,
  onToggleAll,
}: {
  toggles: Toggles;
  hidden: HiddenPrefixes;
  onToggle: (alias: string) => void;
  onToggleAll: (aliases: string[]) => void;
}) {
  const id = useId();
  const navigation = useNavigation();
  const dataModel = useDataModel();
  const inUse = marksInUse(navigation, toggles, dataModel);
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
  const hidden = hiddenInUse(hiddenPrefixes, prefixesInUse(navigation, toggles, dataModel));
  const matchesPrefix = (node: TreeNode) => !hidden.has(prefixOf(node, dataModel));
  const hiddenImport = hiddenInUse(hiddenImports, [
    ...importsInUse(navigation, toggles, dataModel).keys(),
  ]);
  // What comes from no import, such as the data model's own, is not filtered by one.
  const matchesImport = (node: TreeNode) => !node.source || !hiddenImport.has(node.source.value);

  const matches = (node: TreeNode) =>
    matchesOrigin(toggles)(node) &&
    matchesKind(toggles)(node) &&
    matchesPrefix(node) &&
    matchesImport(node) &&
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
    !!query;
  const filter = (nodes: TreeNode[]) => (filtering ? filterTree(nodes, matches) : nodes);

  const classes = filter(navigation.classes);
  const shapesWithoutClass = filter(navigation.shapesWithoutClass);
  const groups = filter(navigation.groups);
  const anonymousClasses = filter(navigation.anonymousClasses);
  const empty = [classes, shapesWithoutClass, groups, anonymousClasses].every(
    (nodes) => nodes.length === 0,
  );
  return { classes, shapesWithoutClass, groups, anonymousClasses, empty, filtering };
}

// The classes and shapes (property groups aren't part of it) as a graph.
function SidebarGraph({ moving, ...filters }: Filters & { moving: boolean }) {
  const { classes, shapesWithoutClass, anonymousClasses } = useFilteredNavigation(filters);
  return (
    <DataModelGraph
      trees={[classes, shapesWithoutClass, anonymousClasses]}
      propertyTargets={filters.toggles.owl && filters.toggles.shacl}
      moving={moving}
      linkTo={linkTo}
      alsoActiveAt={alsoActiveAt}
    />
  );
}

function Sections(filters: Filters) {
  const { toggles, vocabularies, query } = filters;
  const { classes, shapesWithoutClass, groups, anonymousClasses, empty, filtering } =
    useFilteredNavigation(filters);
  const { expansion, expand } = useExpansion(query);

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
            {toggles.owl && (
              <CreateButton
                {...owlMeta.class.edit}
                label="new-class"
                kind="class"
                type={owl("Class")}
                path="/knowledge/managed/new"
                back="/knowledge/managed"
                to={(segment) => classPath("managed", segment)}
              />
            )}
            {toggles.shacl && (
              <CreateButton
                {...shaclMeta.shape.edit}
                label="new-shape"
                kind="shape"
                type={sh("NodeShape")}
                path="/shapes/managed/new/shape"
                back="/shapes/managed"
                to={(segment) => subjectPath("managed", "shape", segment)}
              />
            )}
          </div>
        </header>
        {/* For the tree below and the sections after it. */}
        {!empty && <ExpansionButtons expand={expand} />}
        {empty && filtering ? (
          <p>
            <Localized id="sidebar-no-match" />
          </p>
        ) : classes.length ? (
          <Tree nodes={classes} linkTo={linkTo} alsoActiveAt={alsoActiveAt} />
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
      {vocabularies.shacl && (
        <Section
          title="sidebar-property-groups"
          nodes={groups}
          filtering={filtering}
          action={
            <CreateButton
              {...shaclMeta.shape.edit}
              label="new-group"
              kind="group"
              type={sh("PropertyGroup")}
              path="/shapes/managed/new/group"
              back="/shapes/managed"
              to={(segment) => subjectPath("managed", "group", segment)}
            />
          }
        />
      )}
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
