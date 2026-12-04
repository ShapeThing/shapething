import { Localized, useLocalization } from "@fluent/react";
import { createContext, use, useState } from "react";
import { NavLink, useLocation } from "react-router";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { deactivatedClass } from "../data-model/editGraphs.ts";
import { termKey } from "../data-model/rdf.ts";
import { termToSegment } from "../data-model/segments.ts";
import type { TreeNode } from "../data-model/tree.ts";
import { markOf } from "./navigation/navigation.ts";
import { ProblemShield } from "./ProblemShield.tsx";
import { termTitle, useTermLabel } from "./termLabel.ts";

type TreeProps = {
  nodes: TreeNode[];
  // The node is there for trees that mix kinds and origins, such as the sidebar's.
  linkTo: (segment: string, node: TreeNode) => string;
  // Another page the node's row is selected on, e.g. the class page of a class that is a shape.
  alsoActiveAt?: (segment: string, node: TreeNode) => string | undefined;
};

// Whether every branch and section is open, and how many times Expand all or Collapse all was
// pressed or the search changed: each remounts the branches in that state, after which each opens
// and closes on its own again. The sidebar holds it for all its trees and sections (useExpansion).
export type Expansion = { open: boolean; generation: number };
export const ExpansionContext = createContext<Expansion>({ open: true, generation: 0 });

// The expansion, how to set it, and its search: every change to that opens everything, so the
// matches show.
export function useExpansion(search: string) {
  const [expansion, setExpansion] = useState<Expansion>({ open: true, generation: 0 });
  const expand = (open: boolean) =>
    setExpansion(({ generation }) => ({ open, generation: generation + 1 }));
  const [searched, setSearched] = useState(search);
  if (search !== searched) {
    setSearched(search);
    if (search) expand(true);
  }
  return { expansion, expand };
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

function Branch({ nodes, ...props }: TreeProps) {
  // Keyed by term, so a filter that hides rows above leaves the rest, open or closed, as they are.
  // A term listed twice here is told apart by how many times it came before.
  const seen = new Map<string, number>();
  return (
    <ul className="st-tree">
      {nodes.map((node) => {
        const term = termKey(node.term);
        const occurrence = seen.get(term) ?? 0;
        seen.set(term, occurrence + 1);
        return <TreeItem key={`${term} ${occurrence}`} node={node} {...props} />;
      })}
    </ul>
  );
}

const kindLabels = { class: "kind-class", shape: "kind-shape", group: "kind-group" };

function TreeItem({ node, linkTo, alsoActiveAt }: Omit<TreeProps, "nodes"> & { node: TreeNode }) {
  const dataModel = useDataModel();
  const termLabel = useTermLabel();
  const { pathname } = useLocation();
  const { l10n } = useLocalization();
  const expansion = use(ExpansionContext);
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
      {mark && (
        <span
          className={`st-tree__source${origin === "managed" ? " st-tree__source--own" : ""}`}
          title={mark.title}
        >
          {mark.label}
        </span>
      )}
      {count !== undefined && <span className="st-tree__count">{count}</span>}
    </>
  );
  // Looks like the other rows, but there is nothing to open.
  const entry = inert ? (
    <span className={`st-tree__inert ${className({ isActive: false })}`}>{content}</span>
  ) : (
    <NavLink to={page} className={className}>
      {content}
    </NavLink>
  );

  return (
    <li>
      {node.children.length > 0 ? (
        <details key={expansion.generation} open={expansion.open}>
          <summary>{entry}</summary>
          <Branch nodes={node.children} linkTo={linkTo} alsoActiveAt={alsoActiveAt} />
        </details>
      ) : (
        entry
      )}
    </li>
  );
}
