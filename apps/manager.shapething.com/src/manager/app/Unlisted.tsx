import { use, type ReactNode } from "react";
import { hierarchiesOfShapes, useShapesGraphs } from "../hierarchy/shapesGraphs.ts";
import { useGraphTypes } from "./graphTypes.ts";
import { useNavigation } from "./navigation/navigation.ts";

// Its children, for a graph the sidebar has nothing to list of, nor a way to add it: data without shapes
// that say what is in it, or a graph of no declared kind without a class or shape. It has no sidebar
// then, and its page shows its triples. Suspends while what there is to list loads.
export function Unlisted({ children }: { children: ReactNode }) {
  const { lenses, isDataModel } = useGraphTypes();
  if (isDataModel) return null;
  return lenses[0] === "data" ? (
    <UnlistedData>{children}</UnlistedData>
  ) : (
    <UnlistedKind>{children}</UnlistedKind>
  );
}

function UnlistedData({ children }: { children: ReactNode }) {
  const shapes = useShapesGraphs();
  const shapesGraph = shapes && use(shapes);
  return shapesGraph && hierarchiesOfShapes(shapesGraph).length > 0 ? null : children;
}

function UnlistedKind({ children }: { children: ReactNode }) {
  const { classes, shapesWithoutClass, anonymousClasses } = useNavigation();
  return classes.length + shapesWithoutClass.length + anonymousClasses.length > 0 ? null : children;
}
