import { useId, useMemo } from "react";
import type { Term } from "@rdfjs/types";
import type { ValidationResult } from "@/outputs/render/contexts/validationContext.tsx";
import FormElement from "@/outputs/render/components/FormElement/index.tsx";
import PropertyShapeSources from "@/outputs/render/components/PropertyShapeSources/index.tsx";
import ResultMessages from "@/outputs/render/components/ValidationMessages/ResultMessages.tsx";
import { useContentLanguage } from "@/outputs/render/hooks/useContentLanguage.tsx";
import { useRegisterContentLanguageSwitcherWidget } from "@/outputs/render/hooks/useRegisterContentLanguageSwitcherWidget.tsx";
import { useInterfaceLanguage } from "@/outputs/render/hooks/useInterfaceLanguage.tsx";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import { useViewObjects } from "@/outputs/render/hooks/useDataGraphObjects.tsx";
import { useDerivedValues } from "@/outputs/render/hooks/useDerivedValues.ts";
import { dedupeTerms } from "@/helpers/dedupeTerms.ts";
import { useReactiveRead } from "@/outputs/render/hooks/useReactiveRead.tsx";
import { useIsReport, useReportResults } from "@/outputs/render/hooks/useReportResults.tsx";
import { Localized } from "@fluent/react";
import { useWidget } from "@/outputs/render/hooks/useWidget.tsx";
import MemberShapeList from "@/outputs/render/modes/view/MemberShapeList.tsx";
import PropertyUIComponentObject from "@/outputs/render/modes/view/PropertyUIComponentObject.tsx";
import { diffForValues } from "@/outputs/render/modes/view/propertyDiff.ts";
import { filterByContentLanguage } from "@/helpers/filterByContentLanguage.ts";
import { sortByLanguage } from "@/helpers/sortByLanguage.ts";
import { primarySubtag } from "@/helpers/bestByLanguage.ts";
import { rdf, sh, shui, st } from "@/helpers/namespaces.ts";
import { termKey } from "@/helpers/termKey.ts";
import { groupByPath, groupTemplate, groupValues } from "@/structure/groupByValues.ts";
import { orderByPath, orderDescending, sortForView } from "@/structure/orderByValues.ts";
import { valueNodeLabel } from "@/resolution/label.ts";
import type { PropertyUIElement } from "@/structure/PropertyUIElement.ts";
import { highlightedValues } from "@/structure/highlight.ts";
import { cssClasses } from "@/structure/href.ts";
import "./style.css";

type PropertyUIComponentProps = {
  propertyUIElement: PropertyUIElement;
};

/**
 * The view-mode counterpart to edit mode's PropertyUIComponent: same label/description chrome,
 * but read-only - no add/remove affordances, no empty-widget bookkeeping, and a property with no
 * values to show renders nothing at all rather than an empty field waiting to be filled in.
 */
export default function PropertyUIComponent({ propertyUIElement }: PropertyUIComponentProps) {
  const {
    languageMode,
    viewModeLabelLayout,
    sourcePrefixes,
    diffGraphs,
    highlightGraph,
    enableShPathInLabelTitle,
    enableDefaultValuesInViewMode,
  } = useEnvironment();
  const { activeLanguage } = useContentLanguage();
  const { activeInterfaceLanguage } = useInterfaceLanguage();
  const isRdfLangString = propertyUIElement.get(sh("datatype"))?.equals(rdf("langString"));
  // Resolved on the property shape alone (no valueNode), same reasoning as edit mode's own
  // early useWidget() call: this only needs whichever viewer would apply generically, to check
  // singleUnifiedWidget below - not the one a specific value might additionally score into.
  const widget = useWidget(shui("viewer"), propertyUIElement);
  useRegisterContentLanguageSwitcherWidget(Boolean(isRdfLangString));
  const memberShapeNodes = propertyUIElement.get(sh("memberShape"));

  const labelId = useId();
  const label = propertyUIElement.label([activeInterfaceLanguage]);
  const description = propertyUIElement.description([activeInterfaceLanguage]);

  // sh:values: the values its node expression derives, next to the values the data states.
  const statedObjects = useViewObjects(propertyUIElement);
  const derivedObjects = useDerivedValues(propertyUIElement);
  const dataGraphObjects = useMemo(
    () =>
      derivedObjects.length ? dedupeTerms([...statedObjects, ...derivedObjects]) : statedObjects,
    [statedObjects, derivedObjects],
  );
  // st:mergeAlternatives: one value composed from every branch of the sh:alternativePath, in place
  // of the values of those branches. A branch's values are joined as a list in the content
  // language, or in the interface language when that is a regional form of it - content in "en"
  // under an "en-GB" interface reads "a, b and c", under "en-US" "a, b, and c".
  const mergesAlternatives = propertyUIElement.mergesAlternatives();
  const listLocale =
    primarySubtag(activeInterfaceLanguage) === primarySubtag(activeLanguage)
      ? activeInterfaceLanguage
      : activeLanguage;
  const composedObjects = useReactiveRead(
    propertyUIElement.dataGraph,
    `composed@${propertyUIElement.focusNode.value}@${activeLanguage}@${listLocale}@${mergesAlternatives}`,
    (): Term[] => {
      if (!mergesAlternatives) return [];
      const composed = propertyUIElement.composedObject([activeLanguage], listLocale);
      return composed ? [composed] : [];
    },
  );
  const existingObjects = mergesAlternatives ? composedObjects : dataGraphObjects;
  const unorderedLanguageFilteredObjects =
    languageMode === "individual"
      ? existingObjects
      : filterByContentLanguage(existingObjects, activeLanguage);
  // By st:orderBy, and otherwise (and between equal positions) alphabetically by the label each
  // value is shown with - see sortForView, and why edit mode only sorts by st:orderBy. In
  // "individual" mode the translations then go by language: the active content and interface
  // language first, the rest by language name (sortByLanguage).
  const orderPath = useMemo(() => orderByPath(propertyUIElement), [propertyUIElement]);
  const descending = useMemo(() => orderDescending(propertyUIElement), [propertyUIElement]);
  const languageFilteredObjects = useReactiveRead(
    propertyUIElement.dataGraph,
    `order-by@${descending}@${activeLanguage}@${listLocale}@${languageMode}@${activeInterfaceLanguage}@${unorderedLanguageFilteredObjects.map(termKey).join("\n")}`,
    () => {
      const sorted = sortForView(
        unorderedLanguageFilteredObjects,
        orderPath,
        propertyUIElement.dataGraph,
        (term) =>
          valueNodeLabel({ term, propertyShape: propertyUIElement, languages: [activeLanguage] })
            .value,
        listLocale,
        descending,
      );
      return languageMode === "individual"
        ? sortByLanguage(sorted, [activeLanguage, activeInterfaceLanguage], activeInterfaceLanguage)
        : sorted;
    },
  );

  // st:groupBy: the values in groups by the key st:groupBy (and st:groupTemplate) gives each, in
  // the order above - see structure/groupByValues.ts.
  const groupPath = useMemo(() => groupByPath(propertyUIElement), [propertyUIElement]);
  const groupKeyTemplate = useMemo(() => groupTemplate(propertyUIElement), [propertyUIElement]);
  const groups = useReactiveRead(
    propertyUIElement.dataGraph,
    `group-by@${activeLanguage}@${listLocale}@${languageFilteredObjects.map(termKey).join("\n")}`,
    () =>
      groupPath
        ? groupValues(languageFilteredObjects, {
            path: groupPath,
            template: groupKeyTemplate,
            dataGraph: propertyUIElement.dataGraph,
            languages: [activeLanguage],
            locale: listLocale,
            labelOf: (term) =>
              valueNodeLabel({
                term,
                propertyShape: propertyUIElement,
                languages: [activeLanguage],
              }).value,
          })
        : undefined,
  );

  // A singleUnifiedWidget (e.g. ValueTableViewer) renders once for the whole property and reads
  // every value itself via `shape` - see PropertyUIComponentValues' identical reasoning in edit
  // mode. Passing it every value here would render it once per value instead of once total.
  const isSingleUnifiedWidget = widget?.meta?.singleUnifiedWidget?.(propertyUIElement) === true;
  // Environment.additionsGraph/deletionsGraph - see propertyDiff.ts. Not for a singleUnifiedWidget,
  // which renders every value itself and so has no per-value slot to mark.
  const diff = useMemo(
    () =>
      diffGraphs && !isSingleUnifiedWidget
        ? diffForValues(propertyUIElement, languageFilteredObjects, diffGraphs)
        : undefined,
    [diffGraphs, isSingleUnifiedWidget, propertyUIElement, languageFilteredObjects],
  );
  // An edited text shows as one value (the new one, with the edit marked inside it), so the old
  // value it replaced isn't listed separately.
  const shownObjects = diff?.changedText
    ? languageFilteredObjects.filter((object) => !object.equals(diff.changedText!.removed))
    : languageFilteredObjects;
  const dataObjects = isSingleUnifiedWidget ? shownObjects.slice(0, 1) : shownObjects;

  // Environment.highlightGraph. A singleUnifiedWidget is one slot for every value, so any of them
  // marks it.
  const highlighted = useMemo(
    () => (highlightGraph ? highlightedValues(propertyUIElement, highlightGraph) : []),
    [highlightGraph, propertyUIElement],
  );
  const isHighlighted = (object: Term) =>
    highlighted.some(
      (term) =>
        term.equals(object) ||
        (isSingleUnifiedWidget && existingObjects.some((other) => other.equals(term))),
    );

  // Report mode (see modes/report/): every result about this property, listed below its label and
  // value(s).
  const isReport = useIsReport();
  const reportResults = useReportResults(propertyUIElement);

  // Environment.enableDefaultValuesInViewMode: a property the data states no value for shows its
  // sh:defaultValue values instead - only shown, never written. Not in a report (a missing value is
  // what it reports), not for a sh:memberShape list (no list to walk) and not for a
  // singleUnifiedWidget (it reads the data's values itself, so it would never see a default).
  const isDefault =
    Boolean(enableDefaultValuesInViewMode) &&
    dataObjects.length === 0 &&
    !isReport &&
    memberShapeNodes.length === 0 &&
    !isSingleUnifiedWidget;
  const objects = isDefault ? (propertyUIElement.get(sh("defaultValue")) as Term[]) : dataObjects;

  // Nothing to view: unlike edit mode, there's no empty widget to fall back to - except a report's
  // result about the missing values themselves. Also gates the sh:memberShape branch below - a
  // list property with no head triple yet has nothing to walk.
  if (objects.length === 0 && reportResults.length === 0) return null;

  // "inline" only reads well for a single value sitting beside its label - a list of values (or
  // a singleUnifiedWidget like ValueTableViewer, inherently block-level) instead drops to its own
  // line below the label, same as "block", regardless of the global viewModeLabelLayout setting.
  // A report is always inline instead - the label beside the value(s), the results on the next line.
  // "columns" keeps a list in the column of the values, stacked there - only a singleUnifiedWidget
  // (a table, wanting the full width) still drops to block.
  const isList = memberShapeNodes.length > 0 || isSingleUnifiedWidget || objects.length > 1;
  const labelLayout = isReport
    ? "inline"
    : viewModeLabelLayout === "columns"
      ? isSingleUnifiedWidget
        ? "block"
        : "columns"
      : isList
        ? "block"
        : viewModeLabelLayout;

  const renderObject = (object: Term, key: string | number, labelledBy: string) => (
    <PropertyUIComponentObject
      key={key}
      propertyUIElement={propertyUIElement}
      object={object}
      labelledBy={labelledBy}
      isDefault={isDefault}
      isHighlighted={!isReport && !isDefault && isHighlighted(object)}
      diffStatus={isDefault ? undefined : diff?.status(object)}
      changedFrom={diff?.changedText?.added.equals(object) ? diff.changedText.removed : undefined}
    />
  );

  // The groups of the values in this row, when st:groupBy applies: only to the values the data
  // states, all of them in one row (not to defaults, a report's rows or a singleUnifiedWidget).
  const groupsFor = (rowObjects: Term[]) =>
    groups && !isDefault && !isReport && !isSingleUnifiedWidget && rowObjects === objects
      ? groups
          .map((group) => ({
            ...group,
            objects: group.objects.filter((object) => rowObjects.some((row) => row.equals(object))),
          }))
          .filter((group) => group.objects.length > 0)
      : undefined;

  const renderValues = (
    rowObjects: Term[],
    labelledBy: string,
    rowGroups = groupsFor(rowObjects),
  ) =>
    rowObjects.length === 0 ? (
      isReport ? (
        <Localized id="report-no-value">
          <span className="st-report-no-value">No value has been given</span>
        </Localized>
      ) : null
    ) : memberShapeNodes.length > 0 ? (
      <MemberShapeList
        propertyUIElement={propertyUIElement}
        memberShapeNodes={memberShapeNodes}
        labelledBy={labelledBy}
      />
    ) : rowGroups ? (
      // st:groupBy: each group in an element of its own, its key as the heading (none for the
      // values without a key), its values below it.
      <div className="st-property-items st-property-items--grouped">
        {rowGroups.map((group) => (
          <div key={group.key} className="st-value-group" data-group-key={group.key}>
            {group.key && <div className="st-value-group__label">{group.key}</div>}
            <div className="st-value-group__items">
              {group.objects.map((object) => renderObject(object, termKey(object), labelledBy))}
            </div>
          </div>
        ))}
      </div>
    ) : (
      <div className="st-property-items">
        {rowObjects.map((object, index) => renderObject(object, index, labelledBy))}
      </div>
    );

  const renderRow = (
    key: string,
    rowLabelId: string,
    rowObjects: Term[],
    rowResults: ValidationResult[],
  ) => (
    <FormElement
      key={key}
      className={cssClasses(propertyUIElement.get(st("cssClass")) as unknown as Term[])}
      label={label}
      showColon={true}
      labelTitle={
        enableShPathInLabelTitle
          ? propertyUIElement.pathAsSparql({ prefixed: true, sourcePrefixes })
          : undefined
      }
      labelSuffix={<PropertyShapeSources propertyUIElement={propertyUIElement} />}
      labelId={rowLabelId}
      dataId={propertyUIElement.dataId()}
      tooltip={description}
      labelLayout={labelLayout}
    >
      {renderValues(rowObjects, rowLabelId)}
      {isReport && (
        <ResultMessages results={rowResults} className="st-validation-messages--report" />
      )}
    </FormElement>
  );

  // In a report, a value with results of its own (e.g. sh:pattern, about that one value) gets a row
  // of its own, its messages right below it - otherwise, with several values, a message wouldn't
  // say which value it's about. The values without such results share one row, and results not
  // about any one shown value (sh:minCount, sh:maxCount, ...) come last.
  const resultsFor = (object: Term) =>
    reportResults.filter((result) => result.value?.equals(object));
  const ownRowObjects =
    isReport && objects.length > 1 && memberShapeNodes.length === 0
      ? objects.filter((object) => resultsFor(object).length > 0)
      : [];
  if (ownRowObjects.length > 0) {
    const sharedObjects = objects.filter((object) => !ownRowObjects.includes(object));
    const otherResults = reportResults.filter(
      (result) => !ownRowObjects.some((object) => result.value?.equals(object)),
    );
    // With no values left to share a row, the remaining results go below the last value instead
    // of in an empty row that would claim "No value has been given".
    const last = ownRowObjects.length - 1;
    const rows = ownRowObjects.map((object, index) =>
      renderRow(
        `value-${index}`,
        `${labelId}-${index}`,
        [object],
        [
          ...resultsFor(object),
          ...(index === last && sharedObjects.length === 0 ? otherResults : []),
        ],
      ),
    );
    if (sharedObjects.length > 0) {
      rows.push(renderRow("shared", labelId, sharedObjects, otherResults));
    }
    return <>{rows}</>;
  }

  return renderRow("all", labelId, objects, reportResults);
}
