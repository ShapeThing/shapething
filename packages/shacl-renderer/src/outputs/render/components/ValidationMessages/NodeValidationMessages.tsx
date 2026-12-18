import { useRef, useSyncExternalStore } from "react";
import ResultMessages from "@/outputs/render/components/ValidationMessages/ResultMessages.tsx";
import { useValidationStore } from "@/outputs/render/hooks/useValidation.tsx";
import { useSubmitAttempt } from "@/outputs/render/hooks/useSubmitAttempt.tsx";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import { sh } from "@/helpers/namespaces.ts";
import { shallowEqualArrays } from "@/outputs/render/contexts/validationIndex.ts";
import type { ValidationResult } from "@/outputs/render/contexts/validationContext.tsx";

const EMPTY: ValidationResult[] = [];

/**
 * Node-level validation results: those whose sh:sourceShape is a node shape (no sh:path) rather
 * than a property shape - e.g. a shape's own sh:sparql, sh:class or sh:node constraint on the focus
 * node itself. No PropertyUIComponent owns them (see matchesProperty), so without this they'd never
 * be shown, and a node-level sh:Violation would silently block submission with no visible reason.
 * Property-level results stay with their own field, so they're excluded here to avoid duplicates.
 */
export default function NodeValidationMessages() {
  const store = useValidationStore();
  const { hasAttemptedSubmit } = useSubmitAttempt();
  const { shapesGraph } = useEnvironment();
  const lastRef = useRef<ValidationResult[]>(EMPTY);

  const getSnapshot = () => {
    if (!hasAttemptedSubmit) {
      if (lastRef.current === EMPTY) return EMPTY;
      lastRef.current = EMPTY;
      return EMPTY;
    }
    const selected = store
      .getSnapshot()
      .index.results.filter(
        (result) =>
          !result.sourceShape || shapesGraph.getQuads(result.sourceShape, sh("path")).length === 0,
      );
    if (shallowEqualArrays(selected, lastRef.current)) return lastRef.current;
    lastRef.current = selected;
    return selected;
  };

  const results = useSyncExternalStore(store.subscribe, getSnapshot);
  return (
    <ResultMessages className="st-validation-messages--node st-node-validation" results={results} />
  );
}
