import { indentWithTab } from "@codemirror/commands";
import { syntaxHighlighting } from "@codemirror/language";
import { linter, lintGutter } from "@codemirror/lint";
import { Compartment, type Extension } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { classHighlighter } from "@lezer/highlight";
import { basicSetup } from "codemirror";
import { sparql, SparqlLanguage } from "codemirror-lang-sparql";
import { useEffect, useEffectEvent, useRef } from "react";
import { spfmt } from "sparql-formatter";
import { factory } from "@/helpers/factory.ts";
import { xsd } from "@/helpers/namespaces.ts";
import { declaredPrefixes, type PrefixDeclaration } from "@/helpers/sparqlPrefixes.ts";
import { useSettled } from "@/outputs/render/contexts/loadingIndicatorContext.tsx";
import { useReactiveRead } from "@/outputs/render/hooks/useReactiveRead.tsx";
import type { WidgetProps } from "@/widgets/types.ts";
import {
  keywordCompletionSource,
  keywordHover,
  localCompletionSource,
  prefixedTermCompletionSource,
  sparqlLinter,
} from "./extensions.ts";
import "./style.css";

// The parts that depend on the declared prefixes, swapped in a Compartment when those change.
const prefixExtensions = (prefixes: PrefixDeclaration[]): Extension => [
  SparqlLanguage.data.of({ autocomplete: localCompletionSource(prefixes) }),
  SparqlLanguage.data.of({ autocomplete: prefixedTermCompletionSource(prefixes) }),
  linter(sparqlLinter(prefixes)),
];

// Ctrl/Cmd+Shift+F: reformat the whole query with sparql-formatter. A query that doesn't parse is
// left as it is.
const formatQuery = (view: EditorView) => {
  try {
    const formatted = spfmt.format(view.state.doc.toString());
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: formatted } });
  } catch {
    // Not valid SPARQL (yet): the linter already says why.
  }
  return true;
};

/**
 * A SPARQL query (an sh:select, sh:ask, sh:construct, ...) in a CodeMirror editor - the editing
 * counterpart of st:SparqlViewer, ported from app.shapething.com's SparqlEditor: syntax
 * highlighting, keyword/prefix/variable completion, a parse-error linter, keyword documentation
 * on hover and Ctrl+Shift+F formatting. The prefixes the node holding the query declares through
 * sh:prefixes (helpers/sparqlPrefixes.ts) are completed and count as declared for the linter, as
 * they do when the query runs - they are not written into the query text.
 *
 * Tokens get CodeMirror's tok-* classes (classHighlighter) and are coloured by style.css from the
 * same --st-code-* theme tokens as the viewer. Like TextAreaEditor, the value is written back on
 * blur, not on every keystroke. Loaded lazily (see widgets/registry.ts): only a form that edits a
 * query pays for CodeMirror.
 */
export default function SparqlEditor({ shape, term, setTerm, labelledBy, autoFocus }: WidgetProps) {
  const prefixes = useReactiveRead(
    shape.dataGraph,
    `sparql-editor-prefixes@${shape.focusNode.termType}:${shape.focusNode.value}`,
    () => declaredPrefixes(shape.focusNode, shape.dataGraph),
  );
  const parentRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const prefixCompartment = useRef(new Compartment());
  const commit = useEffectEvent((value: string) => {
    if (value !== term.value) setTerm(factory.literal(value, xsd("string")));
  });

  // The editor is created once, from the props at mount; later changes are applied by the
  // effects below.
  const createView = useEffectEvent(
    () =>
      new EditorView({
        parent: parentRef.current!,
        doc: term.value,
        extensions: [
          basicSetup,
          sparql(),
          syntaxHighlighting(classHighlighter),
          keymap.of([indentWithTab, { key: "Mod-Shift-f", run: formatQuery }]),
          lintGutter(),
          SparqlLanguage.data.of({ autocomplete: keywordCompletionSource }),
          prefixCompartment.current.of(prefixExtensions(prefixes)),
          keywordHover,
          EditorView.contentAttributes.of(labelledBy ? { "aria-labelledby": labelledBy } : {}),
          EditorView.domEventHandlers({
            blur: (_event, view) => commit(view.state.doc.toString()),
          }),
        ],
      }),
  );

  useEffect(() => {
    const view = createView();
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, []);

  // useReactiveRead hands back the same array while the declarations stay the same.
  useEffect(() => {
    viewRef.current?.dispatch({
      effects: prefixCompartment.current.reconfigure(prefixExtensions(prefixes)),
    });
  }, [prefixes]);

  // A value changed from outside (not by typing here) replaces the document.
  useEffect(() => {
    const view = viewRef.current;
    if (!view || view.hasFocus || view.state.doc.toString() === term.value) return;
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: term.value } });
  }, [term.value]);

  const settled = useSettled();
  useEffect(() => {
    if (autoFocus && settled) viewRef.current?.focus();
  }, [autoFocus, settled]);

  return <div className="st-sparql-editor" ref={parentRef} />;
}
