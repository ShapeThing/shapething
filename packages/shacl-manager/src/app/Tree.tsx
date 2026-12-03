import { useLocalization } from "@fluent/react";
import { NavLink, useLocation } from "react-router";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { deactivatedClass } from "../data-model/editGraphs.ts";
import { termKey } from "../data-model/rdf.ts";
import { termToSegment } from "../data-model/segments.ts";
import type { TreeNode } from "../data-model/tree.ts";
import { ownLabel, sourceLabel } from "./navigation/navigation.ts";
import { termTitle, useTermLabel } from "./termLabel.ts";

type TreeProps = {
  nodes: TreeNode[];
  // The node is there for trees that mix kinds and origins, such as the sidebar's.
  linkTo: (segment: string, node: TreeNode) => string;
  // Another page the node's row is selected on, e.g. the class page of a class that is a shape.
  alsoActiveAt?: (segment: string, node: TreeNode) => string | undefined;
};

export function Tree({ nodes, ...props }: TreeProps) {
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
  const { term, count, kind, alsoShape, origin, source, context } = node;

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

  const entry = (
    <NavLink
      to={page}
      title={title}
      className={(state) =>
        [
          deactivatedClass(dataModel, term)(state),
          activeElsewhere && "active",
          muted && "st-tree__item--imported",
          context && "st-tree__item--context",
        ]
          .filter(Boolean)
          .join(" ")
      }
    >
      {kind && <span className={`st-tree__icon st-tree__icon--${kind}`} aria-hidden="true" />}
      {alsoShape && <span className="st-tree__icon st-tree__icon--shape" aria-hidden="true" />}
      <span className="st-tree__label">{termLabel(term)}</span>
      {source ? (
        <span className="st-tree__source">{sourceLabel(source, dataModel.prefixes)}</span>
      ) : (
        kind &&
        origin === "managed" &&
        ownPrefix && <span className="st-tree__source st-tree__source--own">{ownPrefix}</span>
      )}
      {count !== undefined && <span className="st-tree__count">{count}</span>}
    </NavLink>
  );

  return (
    <li>
      {node.children.length > 0 ? (
        <details open>
          <summary>{entry}</summary>
          <Tree nodes={node.children} linkTo={linkTo} alsoActiveAt={alsoActiveAt} />
        </details>
      ) : (
        entry
      )}
    </li>
  );
}
