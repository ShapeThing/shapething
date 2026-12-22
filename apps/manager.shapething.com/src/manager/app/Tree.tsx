import { Localized, useLocalization } from "@fluent/react";
import { createContext, Fragment, use, useState, type MouseEvent, type ReactNode } from "react";
import { NavLink, useLocation } from "react-router";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { isDeprecated } from "../data-model/deprecated.ts";
import { deactivatedClass } from "../data-model/editGraphs.ts";
import { termKey, type Resource } from "../data-model/rdf.ts";
import { termToSegment } from "../data-model/segments.ts";
import type { TreeNode } from "../data-model/tree.ts";
import { ExpandBelowHint } from "./ExpandBelowHint.tsx";
import { isExpandBelowClick, isOnExpandBelowHint } from "./expandBelow.ts";
import { markOf } from "./navigation/navigation.ts";
import { PrefixChip } from "./PrefixChip.tsx";
import { ProblemShield } from "./ProblemShield.tsx";
import { termTitle, useTermLabel } from "./termLabel.ts";

type TreeProps = {
  nodes: TreeNode[];
  // The node is there for trees that mix kinds and origins, such as the sidebar's.
  linkTo: (segment: string, node: TreeNode) => string;
  // Another page the node's row is selected on, e.g. the class page of a class that is a shape.
  alsoActiveAt?: (segment: string, node: TreeNode) => string | undefined;
  // Shown at the end of the node's row, after its link, such as a class property's place in the
  // application profile.
  aside?: (node: TreeNode) => ReactNode;
  // A branch with the open page below it, which opens whatever the expansion says: when it shows,
  // and again each time that page becomes the one below it. See revealPath.
  reveals?: Set<TreeNode>;
  // Below a node's shapes, when it has more than one: a link for what they make together, such as
  // the form for a class's instances. A line joins the shapes and it (see .st-tree [data-bundle]).
  bundleLink?: (node: TreeNode) => ReactNode;
};

// The nodes above the first row (depth first) whose term `target` is, for Tree's reveals: opening
// them shows that row. Undefined when no row is.
export function revealPath(
  nodes: TreeNode[],
  target: Resource | undefined,
): Set<TreeNode> | undefined {
  if (!target) return undefined;
  const path = new Set<TreeNode>();
  const find = (nodes: TreeNode[]): boolean =>
    nodes.some((node) => {
      if (node.term.equals(target)) return true;
      if (!find(node.children)) return false;
      path.add(node);
      return true;
    });
  return find(nodes) ? path : undefined;
}

// Whether every branch and section is open, and how many times Expand all or Collapse all was
// pressed or the search changed: each puts the branches in that state, after which each opens and
// closes on its own again. The sidebar holds it for all its trees and sections (useExpansion).
export type Expansion = { open: boolean; generation: number };
export const ExpansionContext = createContext<Expansion>({ open: true, generation: 0 });

// The expansion, how to set it, and its search: every change to that opens everything, so the
// matches show. `collapseOnClear`: clearing the search closes everything again, rather than
// leaving all the search opened. `initiallyOpen`: whether everything starts open.
export function useExpansion(
  search: string,
  { collapseOnClear = false, initiallyOpen = true } = {},
) {
  const [expansion, setExpansion] = useState<Expansion>({ open: initiallyOpen, generation: 0 });
  const expand = (open: boolean) =>
    setExpansion(({ generation }) => ({ open, generation: generation + 1 }));
  const [searched, setSearched] = useState(search);
  if (search !== searched) {
    setSearched(search);
    if (search) expand(true);
    else if (collapseOnClear) expand(false);
  }
  return { expansion, expand };
}

// The expansion for the rows below one, and opening all of those: theirs is the one around the row,
// until everything below it is opened, and again once that one changes.
function useExpansionBelow(around: Expansion) {
  // `times` only ever goes up, so the generation below changes with each of both.
  const [opened, setOpened] = useState({ times: 0, around: -1 });
  const below: Expansion =
    opened.times === 0
      ? around
      : {
          open: opened.around === around.generation || around.open,
          generation: around.generation + opened.times,
        };
  const expandBelow = () =>
    setOpened(({ times }) => ({ times: times + 1, around: around.generation }));
  return { below, expandBelow };
}

// Expand all and Collapse all.
export function ExpansionButtons({ expand }: { expand: (open: boolean) => void }) {
  return (
    <div className="st-tree__actions">
      <Localized id="tree-expand-all" attrs={{ "aria-label": true, title: true }}>
        <button type="button" className="st-manager__icon-button" onClick={() => expand(true)}>
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <path d="M7 7l5 5l5 -5" />
            <path d="M7 13l5 5l5 -5" />
          </svg>
        </button>
      </Localized>
      <Localized id="tree-collapse-all" attrs={{ "aria-label": true, title: true }}>
        <button type="button" className="st-manager__icon-button" onClick={() => expand(false)}>
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <path d="M7 11l5 -5l5 5" />
            <path d="M7 17l5 -5l5 5" />
          </svg>
        </button>
      </Localized>
    </div>
  );
}

// A tree; its branches open and close with the expansion around it.
export function Tree(props: TreeProps) {
  return <Branch {...props} />;
}

function Branch({ nodes, parent, ...props }: TreeProps & { parent?: TreeNode }) {
  // Keyed by term, so a filter that hides rows above leaves the rest, open or closed, as they are.
  // A term listed twice here is told apart by how many times it came before.
  const seen = new Map<string, number>();
  // The node's shapes, which come first among its children: bundled when there are several.
  let shapes = 0;
  while (nodes[shapes]?.kind === "shape") shapes++;
  const link = parent && shapes > 1 ? props.bundleLink?.(parent) : undefined;
  const bundled = !!link;
  return (
    <ul className="st-tree">
      {nodes.map((node, index) => {
        const term = termKey(node.term);
        const occurrence = seen.get(term) ?? 0;
        seen.set(term, occurrence + 1);
        return (
          <Fragment key={`${term} ${occurrence}`}>
            <TreeItem node={node} bundled={bundled && index < shapes} {...props} />
            {bundled && index === shapes - 1 && (
              <li data-bundle="" className="st-tree__bundle-link">
                {link}
              </li>
            )}
          </Fragment>
        );
      })}
    </ul>
  );
}

const kindLabels = { class: "kind-class", shape: "kind-shape" };

function TreeItem({
  node,
  linkTo,
  alsoActiveAt,
  aside,
  reveals,
  bundleLink,
  bundled,
}: Omit<TreeProps, "nodes"> & { node: TreeNode; bundled?: boolean }) {
  const dataModel = useDataModel();
  const termLabel = useTermLabel();
  const { pathname } = useLocation();
  const { l10n } = useLocalization();
  const expansion = use(ExpansionContext);
  const { below, expandBelow } = useExpansionBelow(expansion);
  const reveal = !!reveals?.has(node);
  const [open, setOpen] = useState(expansion.open || reveal);
  const [generation, setGeneration] = useState(expansion.generation);
  if (expansion.generation !== generation) {
    setGeneration(expansion.generation);
    setOpen(expansion.open);
  }
  const [revealed, setRevealed] = useState(reveal);
  if (reveal !== revealed) {
    setRevealed(reveal);
    if (reveal) setOpen(true);
  }
  const { term, count, kind, alsoShape, origin, source, context, inert } = node;

  // Its prefix, the same as its prefix chip in the sidebar.
  const mark = markOf(term, node, dataModel);

  const segment = termToSegment(term, dataModel);
  const page = linkTo(segment, node);
  const other = alsoActiveAt?.(segment, node);
  const activeElsewhere = !!other && (pathname === other || pathname.startsWith(`${other}/`));
  // Imported and merely referenced nodes are muted; the data model's own read as normal text.
  const muted = kind && origin !== "managed";
  const title = [
    kind && l10n.getString(alsoShape ? "kind-class-and-shape" : kindLabels[kind]),
    termTitle(term, dataModel),
    isDeprecated(dataModel, term) && l10n.getString("term-deprecated"),
    source && l10n.getString("tree-from", { source: source.value }),
  ]
    .filter(Boolean)
    .join("\n");

  const className = (state: { isActive: boolean }) =>
    [
      deactivatedClass(dataModel, term)(state),
      activeElsewhere && "active",
      muted && "st-tree__item--imported",
      context && "st-tree__item--context",
    ]
      .filter(Boolean)
      .join(" ");
  const content = (
    <>
      {kind && <span className={`st-tree__icon st-tree__icon--${kind}`} aria-hidden="true" />}
      {alsoShape && <span className="st-tree__icon st-tree__icon--shape" aria-hidden="true" />}
      {/* On the label, not the row: the shield's own tooltip would show with it. */}
      <span className="st-tree__label" title={title}>
        {termLabel(term)}
      </span>
      <ProblemShield term={term} withMembers={kind === "shape" || alsoShape} />
      {mark && <PrefixChip mark={mark} own={origin === "managed"} />}
      {count !== undefined && <span className="st-tree__count">{count}</span>}
    </>
  );
  // Looks like the other rows, but there is nothing to open.
  const link = inert ? (
    <span className={`st-tree__inert ${className({ isActive: false })}`}>{content}</span>
  ) : (
    <NavLink to={page} className={className}>
      {content}
    </NavLink>
  );
  const extra = aside?.(node);
  const entry = extra ? (
    <span className="st-tree__row">
      {link}
      {extra}
    </span>
  ) : (
    link
  );

  const onSummaryClick = (event: MouseEvent<HTMLElement>) => {
    if (!isExpandBelowClick(event) || !isOnExpandBelowHint(event)) return;
    event.preventDefault();
    setOpen(true);
    expandBelow();
  };

  return (
    <li data-bundle={bundled ? "" : undefined}>
      {node.children.length > 0 ? (
        <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
          <summary onClick={onSummaryClick}>
            <ExpandBelowHint>
              <span className="st-tree__chevron" />
            </ExpandBelowHint>
            {entry}
          </summary>
          {/* Only while open: a large hierarchy, such as RDA's properties, would otherwise build
              every row below a closed branch too. */}
          {open && (
            <ExpansionContext value={below}>
              <Branch
                nodes={node.children}
                linkTo={linkTo}
                alsoActiveAt={alsoActiveAt}
                aside={aside}
                reveals={reveals}
                bundleLink={bundleLink}
                parent={node}
              />
            </ExpansionContext>
          )}
        </details>
      ) : (
        entry
      )}
    </li>
  );
}
