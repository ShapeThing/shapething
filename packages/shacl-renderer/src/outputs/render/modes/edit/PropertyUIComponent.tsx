import type { Term } from "@rdfjs/types";
import FormElement from "@/outputs/render/components/FormElement/index.tsx";
import PropertyShapeSources from "@/outputs/render/components/PropertyShapeSources/index.tsx";
import Tooltip from "@/outputs/render/components/Tooltip/index.tsx";
import ResultMessages from "@/outputs/render/components/ValidationMessages/ResultMessages.tsx";
import { useContentLanguage } from "@/outputs/render/hooks/useContentLanguage.tsx";
import { useRegisterContentLanguageSwitcherWidget } from "@/outputs/render/hooks/useRegisterContentLanguageSwitcherWidget.tsx";
import { useInterfaceLanguage } from "@/outputs/render/hooks/useInterfaceLanguage.tsx";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import { usePropertyValidationResults } from "@/outputs/render/hooks/usePropertyValidationResults.tsx";
import { useWidget } from "@/outputs/render/hooks/useWidget.tsx";
import MemberShapeList from "@/outputs/render/modes/edit/MemberShapeList.tsx";
import PropertyUIComponentValues from "@/outputs/render/modes/edit/PropertyUIComponentValues.tsx";
import { rdf, sh, shui, st } from "@/helpers/namespaces.ts";
import { Globe } from "@/helpers/icons.tsx";
import { extractServiceEndpoints } from "@/outputs/render/hooks/query.ts";
import type { PropertyUIElement } from "@/structure/PropertyUIElement.ts";
import { searchQueryFor } from "@/widgets/implementations/shui/editors/AutoCompleteEditor/searchQuery.ts";
import { cssClasses } from "@/structure/href.ts";
import "./style.css";
import { useId } from "react";
import { Localized } from "@fluent/react";
import { languageLabels } from "@/helpers/languageLabels.ts";
import { useDataGraphObjects } from "@/outputs/render/hooks/useDataGraphObjects.tsx";
import { severityFromTerm } from "@/helpers/severityFromTerm.ts";

type PropertyUIComponentProps = {
  propertyUIElement: PropertyUIElement;
  // See UIElementChildren - only ever true for the first element of a just-added nested form
  // (DetailsEditor), forwarded on into whichever of MemberShapeList/PropertyUIComponentValues
  // actually renders this property's values.
  autoFocusFirst?: boolean;
  // Suppresses this property's own FormElement label/description (visually and from the DOM),
  // for a caller that already renders this column's label once elsewhere - a MemberShapeList
  // table-mode header, via HorizontalPropertyGroup (see memberShapeTableContext). Real required-
  // field validation is unaffected either way; it's driven by shacl-engine, not this UI marker.
  hideLabel?: boolean;
  // Overrides the aria-labelledby id this property's widget(s) point at - used together with
  // hideLabel, so the widget still resolves an accessible name from the header's own label
  // instead of this (now unrendered) instance's own.
  labelledBy?: string;
};

export default function PropertyUIComponent({
  propertyUIElement,
  autoFocusFirst,
  hideLabel = false,
  labelledBy: labelledByOverride,
}: PropertyUIComponentProps) {
  const { languageMode, enableShPathInLabelTitle, sourcePrefixes } = useEnvironment();
  const { activeLanguage } = useContentLanguage();
  const { activeInterfaceLanguage } = useInterfaceLanguage();
  const isRdfLangString = propertyUIElement.get(sh("datatype"))?.equals(rdf("langString"));
  // Resolved on the property shape alone (no valueNode) so this stays stable across a value's own
  // async default-term resolution and per-value add/remove, rather than tracking whichever widget
  // instance happens to be mounted right now - see useRegisterContentLanguageSwitcherWidget.
  const widget = useWidget(shui("editor"), propertyUIElement);
  useRegisterContentLanguageSwitcherWidget(Boolean(widget?.meta?.needsLanguageSwitcher));
  // sh:memberShape means this property's value is an rdf:List head, not a plain value (or set of
  // values) to render one widget instance per - MemberShapeList owns that rendering entirely,
  // resolving each list item's own widget generically rather than PropertyUIComponentValues'
  // per-value loop, which assumes a value can be read/written directly through this element's
  // sh:path.
  const memberShapeNodes = propertyUIElement.get(sh("memberShape"));

  const labelId = useId();
  const effectiveLabelledBy = labelledByOverride ?? labelId;
  const label = hideLabel ? undefined : propertyUIElement.label([activeInterfaceLanguage]);
  const description = hideLabel
    ? undefined
    : propertyUIElement.description([activeInterfaceLanguage]);
  const minCount = propertyUIElement.get(sh("minCount")) ?? 0;
  const sparqlPath = propertyUIElement.pathAsSparql({ prefixed: true, sourcePrefixes });
  const showLanguageTag = Boolean(activeLanguage) && isRdfLangString && languageMode === "switcher";
  const searchQuery = searchQueryFor(propertyUIElement);
  const showSearchIcon = Boolean(searchQuery);
  const searchEndpoints = searchQuery ? extractServiceEndpoints(searchQuery) : [];
  const listFormat = new Intl.ListFormat(activeInterfaceLanguage, { type: "conjunction" });

  // Real SHACL validation results for this property (see ValidationContextProvider) - only the
  // property-wide ones (e.g. sh:minCount, no `value`): per-value ones (e.g. sh:pattern tied to one
  // specific value) are shown by PropertyUIComponentObject instead, to avoid reporting them twice.
  const propertyWideResults = usePropertyValidationResults(propertyUIElement, "property-wide");

  // sh:maxCount 0 at its default/explicit sh:Violation severity closes a field off entirely (e.g.
  // a deprecated property): with no values left there is nothing to show or edit, and nothing may
  // be added (PropertyUIComponentAdd hides "+" for the same rule), so the whole field is hidden.
  // Existing values keep it visible so they can still be seen and removed. Warning/Info severities
  // keep the field, since adding past them is allowed.
  const existingObjects = useDataGraphObjects(propertyUIElement);
  const severity = severityFromTerm(propertyUIElement.get(sh("severity")));
  const closedOff =
    propertyUIElement.get(sh("maxCount")) === 0 && (severity === undefined || severity === "error");
  if (closedOff && existingObjects.length === 0) return null;

  return (
    <FormElement
      className={cssClasses(propertyUIElement.get(st("cssClass")) as unknown as Term[])}
      label={label}
      dataId={propertyUIElement.dataId()}
      labelSuffix={
        label ? (
          <>
            <PropertyShapeSources propertyUIElement={propertyUIElement} />
            {showSearchIcon && (
              <Tooltip
                bare
                enabled
                tip={
                  <>
                    <Localized id="property-federated-search-tooltip">
                      This field searches an external data source
                    </Localized>
                    {searchEndpoints.length > 0 && (
                      <span className="st-property-search-endpoints">
                        {listFormat.format(searchEndpoints)}
                      </span>
                    )}
                  </>
                }
              >
                <span className="st-property-search-chip">
                  <Localized id="property-federated-search-label" attrs={{ "aria-label": true }}>
                    <span
                      className="st-property-search-icon"
                      // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- wraps an inline SVG component, which an <img> can't
                      role="img"
                      aria-label="Federated search"
                      tabIndex={-1}
                    >
                      <Globe />
                    </span>
                  </Localized>
                </span>
              </Tooltip>
            )}
            {showLanguageTag && (
              <span className="st-property-language-tag">
                ({Object.values(languageLabels([activeLanguage], activeInterfaceLanguage))})
              </span>
            )}
          </>
        ) : undefined
      }
      labelTitle={enableShPathInLabelTitle ? sparqlPath : undefined}
      labelId={labelId}
      description={description}
      required={minCount > 0}
    >
      <ResultMessages className="st-validation-messages--property" results={propertyWideResults} />
      {memberShapeNodes.length > 0 ? (
        <MemberShapeList
          propertyUIElement={propertyUIElement}
          memberShapeNodes={memberShapeNodes}
          labelledBy={effectiveLabelledBy}
          autoFocusFirst={autoFocusFirst}
        />
      ) : (
        <PropertyUIComponentValues
          propertyUIElement={propertyUIElement}
          labelId={effectiveLabelledBy}
          autoFocusFirst={autoFocusFirst}
        />
      )}
    </FormElement>
  );
}
