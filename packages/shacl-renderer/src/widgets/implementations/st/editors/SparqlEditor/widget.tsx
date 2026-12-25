import { SparqlEditor as Editor } from "@shapething/sparql-editor";
import "@shapething/sparql-editor/style.css";
import { useMemo } from "react";
import { factory } from "@/helpers/factory.ts";
import { xsd } from "@/helpers/namespaces.ts";
import { declaredPrefixes } from "@/helpers/sparqlPrefixes.ts";
import { useSettled } from "@/outputs/render/contexts/loadingIndicatorContext.tsx";
import { useReactiveRead } from "@/outputs/render/hooks/useReactiveRead.tsx";
import type { WidgetProps } from "@/widgets/types.ts";

/**
 * A SPARQL query (an sh:select, sh:ask, sh:construct, ...) in the editor of @shapething/sparql-editor -
 * the editing counterpart of st:SparqlViewer. The prefixes the node holding the query declares through
 * sh:prefixes (helpers/sparqlPrefixes.ts) are completed and count as declared for the linter, as
 * they do when the query runs - they are not written into the query text.
 *
 * Like TextAreaEditor, the value is written back on blur, not on every keystroke. Loaded lazily (see
 * widgets/registry.ts): only a form that edits a query pays for CodeMirror.
 */
export default function SparqlEditor({ shape, term, setTerm, labelledBy, autoFocus }: WidgetProps) {
  // The same array while the declarations stay the same.
  const declared = useReactiveRead(
    shape.dataGraph,
    `sparql-editor-prefixes@${shape.focusNode.termType}:${shape.focusNode.value}`,
    () => declaredPrefixes(shape.focusNode, shape.dataGraph),
  );
  const prefixes = useMemo(
    () => Object.fromEntries(declared.map(({ prefix, namespace }) => [prefix, namespace])),
    [declared],
  );
  const settled = useSettled();
  return (
    <Editor
      value={term.value}
      onBlur={(value) => {
        if (value !== term.value) setTerm(factory.literal(value, xsd("string")));
      }}
      prefixes={prefixes}
      labelledBy={labelledBy}
      autoFocus={autoFocus && settled}
    />
  );
}
