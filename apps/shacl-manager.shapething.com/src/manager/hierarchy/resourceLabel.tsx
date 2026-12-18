import { type ReactNode, use } from "react";
import { useBestByLanguage } from "../app/termLabel.ts";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { Resource } from "../data-model/rdf.ts";
import { useRowDetails } from "./details.ts";
import type { Hierarchy } from "./roles.ts";
import { hierarchiesOfShapes, ShapesGraphsContext } from "./shapesGraphs.ts";

// The hierarchy of the open data graph, if its shapes graphs describe one; suspends while they
// load.
export function useHierarchy(): Hierarchy | undefined {
  const shapes = use(ShapesGraphsContext);
  const store = shapes && use(shapes);
  return store ? hierarchiesOfShapes(store)[0] : undefined;
}

// A resource's label as its row in the hierarchy has it (its shui:LabelRole), for `children` to
// show: undefined while it loads, and without a hierarchy. The manager's own labels read the data
// model's label predicates, which a data graph's resources need not use.
export function ResourceLabel({
  term,
  children,
}: {
  term: Resource;
  children: (label: string | undefined) => ReactNode;
}) {
  const hierarchy = useHierarchy();
  return hierarchy ? (
    <HierarchyLabel term={term} hierarchy={hierarchy}>
      {children}
    </HierarchyLabel>
  ) : (
    children(undefined)
  );
}

function HierarchyLabel({
  term,
  hierarchy,
  children,
}: {
  term: Resource;
  hierarchy: Hierarchy;
  children: (label: string | undefined) => ReactNode;
}) {
  const { store } = useDataModel();
  const bestByLanguage = useBestByLanguage();
  const [details] = useRowDetails(store, hierarchy, "", [term]);
  return children(details && bestByLanguage(details.labels)?.value);
}
