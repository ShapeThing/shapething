import { Localized } from "@fluent/react";
import { owl, sh } from "@shapething/shacl-renderer";
import { Suspense, useDeferredValue, useEffect, useId, useState, type ReactNode } from "react";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { useVocabularies, type Vocabularies } from "../data-model/vocabularies.ts";
import type { TreeNode } from "../data-model/tree.ts";
import { owlMeta } from "../owl/metaShapes.ts";
import { shaclMeta } from "../shacl/metaShapes.ts";
import { DataModelHeader } from "./DataModelPage.tsx";
import { CreateButton } from "./edit/CreateButton.tsx";
import { filterTree, useNavigation } from "./navigation/navigation.ts";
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

// A row with nothing on would show nothing at all, so it counts as all on: the tree shows that
// straight away, the chips follow after a moment.
function filled(toggles: Toggles): Toggles {
  const next = { ...toggles };
  for (const row of chipRows) {
    if (row.chips.some((chip) => next[chip.value])) continue;
    for (const chip of row.chips) next[chip.value] = true;
  }
  return next;
}

// What the data model is not stays off, whatever was last chosen; with nothing it is left on, all
// of what it is.
function available(toggles: Toggles, vocabularies: Vocabularies): Toggles {
  const next = {
    ...toggles,
    owl: toggles.owl && vocabularies.owl,
    shacl: toggles.shacl && vocabularies.shacl,
  };
  if (!next.owl && !next.shacl) Object.assign(next, vocabularies);
  return next;
}

const fillDelay = 1000;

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
    return filled(next);
  } catch {
    return defaultToggles;
  }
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
  // Stored as the tree shows them: a row left empty is all on.
  useEffect(() => saveToggles(filled(toggles)), [toggles]);
  const toggle = (key: Toggle) => setToggles((current) => ({ ...current, [key]: !current[key] }));
  const empty = chipRows.some((row) => row.chips.every((chip) => !toggles[chip.value]));
  useEffect(() => {
    if (!empty) return;
    const timer = setTimeout(() => setToggles(filled), fillDelay);
    return () => clearTimeout(timer);
  }, [empty, toggles]);
  const [text, setText] = useState("");
  const query = useDeferredValue(text.trim().toLowerCase());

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
        <Chips toggles={toggles} onToggle={toggle} vocabularies={vocabularies} />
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
            toggles={available(filled(toggles), vocabularies)}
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
}: {
  toggles: Toggles;
  onToggle: (key: Toggle) => void;
  vocabularies: Vocabularies;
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
    </div>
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
  vocabularies,
  query,
}: {
  toggles: Toggles;
  vocabularies: Vocabularies;
  query: string;
}) {
  const navigation = useNavigation();
  const dataModel = useDataModel();
  const termLabel = useTermLabel();

  const matches = (node: TreeNode) =>
    matchesOrigin(toggles)(node) &&
    matchesKind(toggles)(node) &&
    (!query ||
      termLabel(node.term).toLowerCase().includes(query) ||
      termTitle(node.term, dataModel).toLowerCase().includes(query));
  // Leaving out what the data model is not isn't a filter the user set.
  const filtering =
    !toggles.managed ||
    !toggles.imported ||
    toggles.owl !== vocabularies.owl ||
    toggles.shacl !== vocabularies.shacl ||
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
