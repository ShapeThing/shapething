import { ShaclRenderer } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import type { ReactNode } from "react";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { factory, type Resource } from "../data-model/rdf.ts";
import { Found } from "./Found.tsx";
import { type HeadingActions, type HeadingFallbacks, SubjectHeading } from "./SubjectHeading.tsx";
import { useRendererProps, type ShapeSource } from "./rendererProps.ts";
import { useTermParam } from "./useTermParam.ts";

// How a kind of node is shown, and how it is edited: the same shape, each with a layout of its own on top.
export type MetaShapes = { view: ShapeSource; edit: ShapeSource };

export function metaShapes(
  shape: string,
  editLayout: string,
  nodeShape: string,
  { fixedType = false, viewLayout = "" } = {},
): MetaShapes {
  const root = factory.namedNode(nodeShape);
  return {
    view: { shapesGraph: `${shape}\n${viewLayout}`, nodeShape: root },
    edit: { shapesGraph: `${shape}\n${editLayout}`, nodeShape: root, fixedType },
  };
}

type MetaViewProps = {
  term: Resource;
  shapes: MetaShapes;
  // What the heading offers besides editing through `shapes`, see HeadingActions.
  actions?: HeadingActions;
  // Shown in an actions row above the view.
  children?: ReactNode;
  // A heading above the view, for a page the section's own heading doesn't already name. Without
  // it the section's heading holds the actions.
  heading?: boolean | HeadingFallbacks;
  // Shown beside the view, when it renders anything.
  aside?: ReactNode;
  // Shown below the view.
  below?: ReactNode;
  // Marks these triples in the view, and scrolls to the first.
  highlightGraph?: RdfStore;
};

export function MetaView({
  term,
  shapes,
  actions,
  children,
  heading,
  aside,
  below,
  highlightGraph,
}: MetaViewProps) {
  const { store } = useDataModel();
  const rendererProps = useRendererProps(shapes.view);

  return (
    <div className="st-meta">
      {heading && (
        <SubjectHeading
          term={term}
          fallbacks={heading === true ? {} : heading}
          actions={{ edit: { shapes: shapes.edit }, ...actions }}
        />
      )}
      {children && <div className="st-meta__actions">{children}</div>}
      <div className="st-meta__body">
        <ShaclRenderer
          {...rendererProps}
          mode="view"
          dataGraph={store}
          highlightGraph={highlightGraph}
          focusNode={term}
          viewModeLabelLayout="columns"
        />
        {aside}
      </div>
      {below}
    </div>
  );
}

// The page of the node a route parameter names, e.g. a list item's.
export function MetaPage({ param, ...props }: { param: string } & Omit<MetaViewProps, "term">) {
  const term = useTermParam(param);
  return <Found param={param}>{term && <MetaView term={term} {...props} />}</Found>;
}
