import type { Quad_Subject } from "@rdfjs/types";
import { Fragment } from "react";
import { useCssImports } from "@/outputs/render/hooks/useCssImports.ts";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import { useInterfaceLanguage } from "@/outputs/render/hooks/useInterfaceLanguage.tsx";
import { useTargetWhereFragments } from "@/outputs/render/hooks/useTargetWhereFragments.tsx";
import { useDeactivatedShapes } from "@/outputs/render/hooks/useDeactivatedShapes.tsx";
import { dedupeTerms } from "@/helpers/dedupeTerms.ts";
import { termKey } from "@/helpers/termKey.ts";
import { NodeUIElement } from "@/structure/NodeUIElement.ts";
import { useMemo } from "react";
import NodeUIElementChildren from "@/outputs/render/modes/view/NodeUIElementChildren.tsx";
import { resolvedWidgets } from "@/preprocess/widgets.ts";

export default function NodeUIComponent({ noWrapper }: { noWrapper?: boolean }) {
  const { focusNode, shapesGraph, dataGraph, scoresGraph, widgets, nodeShapes } = useEnvironment();
  const { activeInterfaceLanguage } = useInterfaceLanguage();
  // See modes/edit/NodeUIComponent.tsx's own comment on why this is folded in here rather than
  // into Environment.nodeShapes itself.
  const targetWhereFragments = useTargetWhereFragments(shapesGraph, dataGraph, focusNode);
  // Likewise for shapes whose sh:deactivated node expression currently holds.
  const deactivatedShapes = useDeactivatedShapes(shapesGraph, dataGraph, focusNode);
  // A start shape whose own sh:deactivated expression holds is left out entirely.
  const effectiveNodeShapes = useMemo(
    () =>
      (dedupeTerms([...nodeShapes, ...targetWhereFragments]) as Quad_Subject[]).filter(
        (shape) => !deactivatedShapes.has(termKey(shape)),
      ),
    [nodeShapes, targetWhereFragments, deactivatedShapes],
  );
  const nodeUiElement = useMemo(
    () =>
      new NodeUIElement({
        shapesGraph,
        dataGraph,
        scoresGraph,
        widgetRegistry: resolvedWidgets(widgets),
        focusNode,
        nodeShapes: effectiveNodeShapes,
        deactivatedShapes,
      }),
    [
      shapesGraph,
      dataGraph,
      scoresGraph,
      widgets,
      focusNode,
      effectiveNodeShapes,
      deactivatedShapes,
    ],
  );
  const description = nodeUiElement.description([activeInterfaceLanguage]);
  const cssImports = useMemo(() => nodeUiElement.cssImports(), [nodeUiElement]);
  useCssImports(cssImports);
  const WrapperElement = noWrapper ? Fragment : "section";
  const attributes = noWrapper ? {} : { className: "st-node-ui-component" };

  return (
    <WrapperElement {...attributes}>
      {description && <p className="st-node-ui-component__description">{description}</p>}
      <NodeUIElementChildren nodeUiElement={nodeUiElement} />
    </WrapperElement>
  );
}
