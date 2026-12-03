import { Localized } from "@fluent/react";
import { owl, sh } from "@shapething/shacl-renderer";
import { Suspense, useDeferredValue, useEffect, useId, useState, type ReactNode } from "react";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { useVocabularies, type Vocabularies } from "../data-model/vocabularies.ts";
import { namespaceAlias } from "../data-model/prefixes.ts";
import type { TreeNode } from "../data-model/tree.ts";
import { owlMeta } from "../owl/metaShapes.ts";
import { shaclMeta } from "../shacl/metaShapes.ts";
import { DataModelHeader } from "./DataModelPage.tsx";
import { CreateButton } from "./edit/CreateButton.tsx";
import { filterTree, useNavigation, type Navigation } from "./navigation/navigation.ts";
import { classPath, subjectPath } from "./paths.ts";
import { termTitle, useTermLabel } from "./termLabel.ts";
import { SidebarResizer } from "./SidebarResizer.tsx";
import { vocabularyClass } from "./vocabulary.ts";
import { Tree } from "./Tree.tsx";

// What to show, each toggled on its own: knowledge (OWL classes) and shapes (SHACL shapes and
// groups), from the data model itself (managed) and from its imports.
type Toggles = { owl: boolean; shacl: boolean; managed: boolean; imported: boolean };
type Toggle = keyof Toggles;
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

const defaultToggles: Toggles = { owl: true, shacl: true, managed: true, imported: false };
const storageKey = "st-sidebar-filters";

// The toggles as last set, per browser; anything missing or unreadable takes its default.
function loadToggles(): Toggles {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
    const next = { ...defaultToggles };
    for (const key of Object.keys(next) as Toggle[]) {
      const value = (stored as Partial<Record<Toggle, unknown>>)?.[key];
      if (typeof value === "boolean") next[key] = value;
    }
    return next;
  } catch {
    return defaultToggles;
  }
}

// The prefixes turned off, by alias: what isn't stored here shows, so a new prefix starts on.
type HiddenPrefixes = string[];
const prefixStorageKey = "st-sidebar-hidden-prefixes";

// An IRI in none of the prefixes' namespaces; no alias contains a "#".
const OTHER = "#";

function loadHiddenPrefixes(): HiddenPrefixes {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(prefixStorageKey) ?? "[]");
    return Array.isArray(stored) ? stored.filter((alias) => typeof alias === "string") : [];
  } catch {
    return [];
  }
}

// The prefix chip a node goes with: its IRI's. A blank node, such as an anonymous class, has none of
// its own and goes with the graph it is declared in, as the badge on its row shows.
function prefixOf(node: TreeNode, { prefixes, dataModelIRI }: DataModel): string {
  if (node.term.termType === "NamedNode") return namespaceAlias(node.term.value, prefixes) ?? OTHER;
  const graph = node.source?.value ?? (node.origin === "managed" ? dataModelIRI.value : undefined);
  if (!graph) return OTHER;
  return (
    namespaceAlias(`${graph}#`, prefixes) ??
    namespaceAlias(`${graph}/`, prefixes) ??
    namespaceAlias(graph, prefixes) ??
    OTHER
  );
}

// The prefixes of what the other chips show, sorted, the IRIs in none of them last.
function prefixesInUse(navigation: Navigation, toggles: Toggles, dataModel: DataModel): string[] {
  const shown = (node: TreeNode) => matchesOrigin(toggles)(node) && matchesKind(toggles)(node);
  const used = new Set<string>();
  const walk = (nodes: TreeNode[]) => {
    for (const node of nodes) {
      if (shown(node)) used.add(prefixOf(node, dataModel));
      walk(node.children);
    }
  };
  walk([
    ...navigation.classes,
    ...navigation.shapesWithoutClass,
    ...navigation.groups,
    ...navigation.anonymousClasses,
  ]);
  const aliases = [...used].filter((alias) => alias !== OTHER).sort();
  return used.has(OTHER) ? [...aliases, OTHER] : aliases;
}

// The prefixes hidden among those in use. With one prefix there are no chips to choose with.
function hiddenInUse(hidden: HiddenPrefixes, inUse: string[]): Set<string> {
  return new Set(inUse.length < 2 ? [] : inUse.filter((alias) => hidden.includes(alias)));
}

function saveToggles(toggles: Toggles) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(toggles));
  } catch {
    // Not remembered then, it still works for this visit.
  }
}

// One tree for classes and shapes, from the data model and its imports together. Where something
// comes from is a marker on its row and a filter, not a separate tab.
export function Sidebar() {
  const vocabularies = useVocabularies();
  const [toggles, setToggles] = useState(loadToggles);
  useEffect(() => saveToggles(toggles), [toggles]);
  const toggle = (key: Toggle) => setToggles((current) => ({ ...current, [key]: !current[key] }));
  const [hiddenPrefixes, setHiddenPrefixes] = useState(loadHiddenPrefixes);
  useEffect(() => {
    try {
      localStorage.setItem(prefixStorageKey, JSON.stringify(hiddenPrefixes));
    } catch {
      // Not remembered then, it still works for this visit.
    }
  }, [hiddenPrefixes]);
  const togglePrefix = (alias: string) =>
    setHiddenPrefixes((current) =>
      current.includes(alias) ? current.filter((other) => other !== alias) : [...current, alias],
    );
  const [text, setText] = useState("");
  const query = useDeferredValue(text.trim().toLowerCase());
  const shown = available(toggles, vocabularies);

  return (
    <aside className="st-manager__sidebar">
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
        <Chips toggles={toggles} onToggle={toggle} vocabularies={vocabularies}>
          {/* The prefixes come with the tree: until it is there, their row is too. */}
          <Suspense fallback={null}>
            <PrefixChips toggles={shown} hidden={hiddenPrefixes} onToggle={togglePrefix} />
          </Suspense>
        </Chips>
      </div>
      <div className="st-manager__sidebar-content">
        <Suspense
          fallback={
            <p>
              <Localized id="data-model-loading" />
            </p>
          }
        >
          <Sections
            toggles={shown}
            hiddenPrefixes={hiddenPrefixes}
            vocabularies={vocabularies}
            query={query}
          />
        </Suspense>
      </div>
      <SidebarResizer />
    </aside>
  );
}

// Only a choice between what the data model is: one kind alone needs no chips.
function Chips({
  toggles,
  onToggle,
  vocabularies,
  children,
}: {
  toggles: Toggles;
  onToggle: (key: Toggle) => void;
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
        />
      ))}
      {children}
    </div>
  );
}

// One chip per prefix of what the tree shows, its namespace as its title. A row with a single
// prefix has nothing to choose and is left out.
function PrefixChips({
  toggles,
  hidden,
  onToggle,
}: {
  toggles: Toggles;
  hidden: HiddenPrefixes;
  onToggle: (alias: string) => void;
}) {
  const id = useId();
  const navigation = useNavigation();
  const dataModel = useDataModel();
  const { prefixes } = dataModel;
  const inUse = prefixesInUse(navigation, toggles, dataModel);
  if (inUse.length < 2) return null;

  return (
    <>
      <span id={id} className="st-manager__filter-label">
        <Localized id="sidebar-prefix" />
      </span>
      <div className="st-manager__filter-chips" role="group" aria-labelledby={id}>
        {inUse.map((alias) =>
          alias === OTHER ? (
            <Localized key={alias} id="sidebar-chip-other-prefix" attrs={{ title: true }}>
              <button
                type="button"
                aria-pressed={!hidden.includes(alias)}
                onClick={() => onToggle(alias)}
              />
            </Localized>
          ) : alias === "" ? (
            // The empty prefix (":") has no name to show.
            <Localized key={alias} id="sidebar-chip-empty-prefix">
              <button
                type="button"
                title={prefixes[alias]}
                aria-pressed={!hidden.includes(alias)}
                onClick={() => onToggle(alias)}
              />
            </Localized>
          ) : (
            <button
              key={alias}
              type="button"
              title={prefixes[alias]}
              aria-pressed={!hidden.includes(alias)}
              onClick={() => onToggle(alias)}
            >
              {alias}
            </button>
          ),
        )}
      </div>
    </>
  );
}

function ChipRow({
  id,
  row,
  toggles,
  onToggle,
}: {
  id: string;
  row: (typeof chipRows)[number];
  toggles: Toggles;
  onToggle: (key: Toggle) => void;
}) {
  return (
    <>
      <span id={id} className="st-manager__filter-label">
        <Localized id={row.label} />
      </span>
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

function Sections({
  toggles,
  hiddenPrefixes,
  vocabularies,
  query,
}: {
  toggles: Toggles;
  hiddenPrefixes: HiddenPrefixes;
  vocabularies: Vocabularies;
  query: string;
}) {
  const navigation = useNavigation();
  const dataModel = useDataModel();
  const termLabel = useTermLabel();
  const hidden = hiddenInUse(hiddenPrefixes, prefixesInUse(navigation, toggles, dataModel));
  const matchesPrefix = (node: TreeNode) => !hidden.has(prefixOf(node, dataModel));

  const matches = (node: TreeNode) =>
    matchesOrigin(toggles)(node) &&
    matchesKind(toggles)(node) &&
    matchesPrefix(node) &&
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
    !!query;
  const filter = (nodes: TreeNode[]) => (filtering ? filterTree(nodes, matches) : nodes);

  const classes = filter(navigation.classes);
  const shapesWithoutClass = filter(navigation.shapesWithoutClass);
  const groups = filter(navigation.groups);
  const anonymousClasses = filter(navigation.anonymousClasses);
  const empty = [classes, shapesWithoutClass, groups, anonymousClasses].every(
    (nodes) => nodes.length === 0,
  );

  return (
    <>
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
    </>
  );
}

const hasManaged = (nodes: TreeNode[]): boolean =>
  nodes.some((node) => node.origin === "managed" || hasManaged(node.children));

// A secondary section (its title a message id): collapsed, unless the data model has something of its own in it or a
// filter is on. Without anything to show and nothing to create, it is left out.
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
  if (!nodes.length && (filtering || !action)) return null;
  const open = filtering || hasManaged(nodes);

  return (
    <section>
      {/* Remounted when the filter turns on or off, so it opens and closes with it. */}
      <details key={String(open)} open={open} className="st-manager__collapsible">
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
