import { Localized, useLocalization } from "@fluent/react";
import { createContext, use, useState } from "react";
import { NavLink, useLocation } from "react-router";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { deactivatedClass } from "../data-model/editGraphs.ts";
import { termKey } from "../data-model/rdf.ts";
import { termToSegment } from "../data-model/segments.ts";
import type { TreeNode } from "../data-model/tree.ts";
import { ownLabel, sourceLabel } from "./navigation/navigation.ts";
import { ProblemShield } from "./ProblemShield.tsx";
import { termTitle, useTermLabel } from "./termLabel.ts";

type TreeProps = {
  nodes: TreeNode[];
  // The node is there for trees that mix kinds and origins, such as the sidebar's.
  linkTo: (segment: string, node: TreeNode) => string;
  // Another page the node's row is selected on, e.g. the class page of a class that is a shape.
  alsoActiveAt?: (segment: string, node: TreeNode) => string | undefined;
};

// Whether every branch is open, and how many times Expand all or Collapse all was pressed: each
// press remounts the branches in that state, after which each opens and closes on its own again.
type Expansion = { open: boolean; generation: number };
const ExpansionContext = createContext<Expansion>({ open: true, generation: 0 });

// A tree, with Expand all and Collapse all above it when it has branches to open and close.
export function Tree(props: TreeProps) {
  const [expansion, setExpansion] = useState<Expansion>({ open: true, generation: 0 });
  const expand = (open: boolean) =>
    setExpansion(({ generation }) => ({ open, generation: generation + 1 }));
  const nested = props.nodes.some((node) => node.children.length > 0);

  return (
    <ExpansionContext value={expansion}>
      {nested && (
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
      )}
      <Branch {...props} />
    </ExpansionContext>
  );
}

function Branch({ nodes, ...props }: TreeProps) {
  return (
    <ul className="st-tree">
      {nodes.map((node, index) => (
        <TreeItem key={`${termKey(node.term)} ${index}`} node={node} {...props} />
      ))}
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

  const ownPrefix = ownLabel(dataModel);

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
      <span className="st-tree__label">{termLabel(term)}</span>
      <ProblemShield term={term} withMembers={kind === "shape" || alsoShape} />
      {source ? (
        <span className="st-tree__source">{sourceLabel(source, dataModel.prefixes)}</span>
      ) : (
        kind &&
        origin === "managed" &&
        ownPrefix && <span className="st-tree__source st-tree__source--own">{ownPrefix}</span>
      )}
      {count !== undefined && <span className="st-tree__count">{count}</span>}
    </>
  );
  // Looks like the other rows, but there is nothing to open.
  const entry = inert ? (
    <span title={title} className={`st-tree__inert ${className({ isActive: false })}`}>
      {content}
    </span>
  ) : (
    <NavLink to={page} title={title} className={className}>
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
