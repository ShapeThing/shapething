import type { Term } from "@rdfjs/types";
import { Localized } from "@fluent/react";
import { Suspense } from "react";
import { Minus } from "@/helpers/icons.tsx";
import { LoadingFallback } from "@/outputs/render/contexts/loadingIndicatorContext.tsx";
import ResultMessages from "@/outputs/render/components/ValidationMessages/ResultMessages.tsx";
import { usePropertyValidationResults } from "@/outputs/render/hooks/usePropertyValidationResults.tsx";
import { worstSeverity } from "@/helpers/worstSeverity.ts";
import SortableRow from "@/outputs/render/modes/edit/SortableRow.tsx";
import WidgetSlot from "@/outputs/render/modes/edit/WidgetSlot.tsx";
import type { PropertyUIElement } from "@/structure/PropertyUIElement.ts";

/**
 * One row of a MemberShapeList - a drag handle and a remove button around a WidgetSlot, which
 * resolves and renders this item's own widget generically (see MemberShapeList/WidgetSlot).
 */
export default function MemberShapeListItem({
  id,
  propertyUIElement,
  memberElement,
  value,
  labelledBy,
  canRemove,
  onChange,
  onRemove,
  autoFocus,
}: {
  id: string;
  // The list's own property. The results of a SHACL 1.0 list path (see listPathMemberShapes.ts) are
  // about its members, so they show at the member; those of a sh:memberShape are about the list.
  propertyUIElement: PropertyUIElement;
  memberElement: PropertyUIElement;
  value: Term;
  labelledBy: string;
  canRemove: boolean;
  onChange: (newValue: Term) => void;
  onRemove: () => void;
  autoFocus?: boolean;
}) {
  const results = usePropertyValidationResults(propertyUIElement, { value });

  return (
    <SortableRow id={id} as="li" className="st-member-shape-list__item">
      <div className="st-member-shape-list__item-main">
        <ResultMessages className="st-validation-messages--value" results={results} />
        <div className="st-member-shape-list__item-widget" data-severity={worstSeverity(results)}>
          <Suspense fallback={<LoadingFallback />}>
            <WidgetSlot
              propertyUIElement={memberElement}
              object={value}
              labelledBy={labelledBy}
              setTerm={onChange}
              // eslint-disable-next-line jsx-a11y/no-autofocus -- widget prop, only set for a value the user just added
              autoFocus={autoFocus}
            />
          </Suspense>
        </div>
      </div>
      <Localized id="member-shape-list-remove-item" attrs={{ "aria-label": true }}>
        <button
          type="button"
          className="st-button"
          disabled={!canRemove}
          aria-label="Remove item"
          onClick={onRemove}
        >
          <Minus />
        </button>
      </Localized>
    </SortableRow>
  );
}
