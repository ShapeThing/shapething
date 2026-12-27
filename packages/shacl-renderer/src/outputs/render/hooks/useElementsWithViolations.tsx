import { useContext, useMemo, useSyncExternalStore } from "react";
import { sh } from "@/helpers/namespaces.ts";
import { termKey } from "@/helpers/termKey.ts";
import { submitAttemptContext } from "@/outputs/render/contexts/submitAttemptContext.tsx";
import {
  validationContext,
  type ValidationResult,
} from "@/outputs/render/contexts/validationContext.tsx";
import type { ValidationIndex } from "@/outputs/render/contexts/validationIndex.ts";
import { selectPropertyResults } from "@/outputs/render/hooks/usePropertyValidationResults.tsx";
import type { ChoiceElement } from "@/structure/ChoiceElement.ts";
import { elementKey } from "@/structure/elementKey.ts";
import type { GroupUIElement } from "@/structure/GroupUIElement.ts";
import type { PropertyUIElement } from "@/structure/PropertyUIElement.ts";
import { reaches } from "@/structure/reaches.ts";

type Element = PropertyUIElement | ChoiceElement | GroupUIElement;

const isViolation = ({ severity }: ValidationResult) => severity.equals(sh("Violation"));

/**
 * Whether `element` holds a field with an sh:Violation: a property's own, one in the nested form of
 * its values, or that of anything in a group or choice.
 */
export function hasViolation(element: Element, index: ValidationIndex): boolean {
  if (element.kind === "group") return element.children.some((child) => hasViolation(child, index));
  if (element.kind === "choice") {
    return element
      .children()
      .flat()
      .some((child) => hasViolation(child, index));
  }
  if (selectPropertyResults(index, element).some(isViolation)) return true;
  const nested = new Set(
    index.results
      .filter((result) => isViolation(result) && !result.focusNode.equals(element.focusNode))
      .map(({ focusNode }) => termKey(focusNode)),
  );
  return (
    nested.size > 0 && reaches(element.dataGraph, element.getObjects(), nested, element.focusNode)
  );
}

const subscribeToNothing = () => () => {};

/**
 * Which of `elements` hold a field with an sh:Violation (see hasViolation), by their elementKey -
 * for a group widget that doesn't render all of its fields, to show where the errors are. Withheld
 * until the first submit attempt, as the errors themselves are (see usePropertyValidationResults),
 * and always empty outside an edit form.
 */
export function useElementsWithViolations(elements: readonly Element[]): ReadonlySet<string> {
  const store = useContext(validationContext);
  const hasAttemptedSubmit = useContext(submitAttemptContext)?.hasAttemptedSubmit ?? false;

  // A string, so an unchanged outcome is the same snapshot.
  const getSnapshot = () => {
    const index = hasAttemptedSubmit ? store?.getSnapshot().index : undefined;
    if (!index?.results.some(isViolation)) return "[]";
    return JSON.stringify(
      elements.filter((element) => hasViolation(element, index)).map(elementKey),
    );
  };

  const keys = useSyncExternalStore(store?.subscribe ?? subscribeToNothing, getSnapshot);
  return useMemo(() => new Set(JSON.parse(keys) as string[]), [keys]);
}
