import ModalPresence from "@/outputs/render/components/Modal/ModalPresence.tsx";
import { clsx } from "clsx";
import { useState } from "react";
import { Localized } from "@fluent/react";
import { Plus } from "@/helpers/icons.tsx";
import EditUIElementChildren from "@/outputs/render/modes/edit/UIElementChildren.tsx";
import ViewUIElementChildren from "@/outputs/render/modes/view/UIElementChildren.tsx";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import { useInterfaceLanguage } from "@/outputs/render/hooks/useInterfaceLanguage.tsx";
import AddPropertyModal from "@/widgets/implementations/st/groups/AddPropertyGroup/AddPropertyModal.tsx";
import type { GroupWidgetProps } from "@/widgets/types.ts";
import "./style.css";

/**
 * A property group with an "Add a property" button: a predicate no shape declares, typed by hand,
 * with a value (see AddPropertyModal). It only writes that value to the data - showing it is up to
 * the shapes: as a node shape's st:missingPropertiesGroup, with enableMissingShapesGeneration, the
 * new predicate gets a generated property shape in this very group (preprocess/shapes.ts's
 * addMissingShapes), whose widget is scored like any other. That is also why this group is there
 * while it is still empty (see structure/groupChildren.ts).
 */
export default function AddPropertyGroup({ group }: GroupWidgetProps) {
  const { mode } = useEnvironment();
  const { activeInterfaceLanguage } = useInterfaceLanguage();
  const [adding, setAdding] = useState(false);
  const label = group.label([activeInterfaceLanguage]);
  const description = group.description([activeInterfaceLanguage]);
  // See PropertyGroup: one registered component for both modes.
  const UIElementChildren = mode === "view" ? ViewUIElementChildren : EditUIElementChildren;

  return (
    <fieldset
      className={clsx("st-property-group st-property-group--add-property", group.cssClass())}
      data-iri={group.node.value}
    >
      {label && (
        <legend className="st-property-group__legend">
          <span className="st-property-group__title">{label}</span>
        </legend>
      )}
      {description && <p className="st-property-group__description">{description}</p>}
      <div className="st-property-group__body">
        <UIElementChildren elements={group.children} />
        {mode !== "view" && (
          <button
            type="button"
            className="st-button st-add-property-group__add"
            onClick={() => setAdding(true)}
          >
            <Plus />
            <Localized id="add-property-group-add">Add a property</Localized>
          </button>
        )}
      </div>
      <ModalPresence>
        {adding && <AddPropertyModal group={group} onClose={() => setAdding(false)} />}
      </ModalPresence>
    </fieldset>
  );
}
