import { autocompletion } from "@codemirror/autocomplete";
import { indentWithTab } from "@codemirror/commands";
import { syntaxHighlighting } from "@codemirror/language";
import { linter, lintGutter } from "@codemirror/lint";
import { Compartment, Prec, type Extension } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { classHighlighter } from "@lezer/highlight";
import { basicSetup } from "codemirror";
import { sparql } from "codemirror-lang-sparql";
import { useEffect, useEffectEvent, useRef } from "react";
import { spfmt } from "sparql-formatter";
import { completionSources, type CompletionOptions } from "./complete.ts";
import { keywordHover } from "./hover.ts";
import { indentation } from "./indent.ts";
import { lintQuery } from "./lint.ts";
import type { Prefixes } from "./prefixes.ts";
import type { Suggest } from "./suggest.ts";
import "./style.css";

export type SparqlEditorProps = {
  value: string;
  // With every change that is typed.
  onChange?: (value: string) => void;
  // When the editor is left, with its text.
  onBlur?: (value: string) => void;
  // Ctrl+Enter, or Cmd+Enter.
  onRun?: (value: string) => void;
  // The prefixes the query can use without declaring them, as what runs it adds them.
  prefixes?: Prefixes;
  // More prefixes to write terms with: a PREFIX is added to the query for the one a picked term needs.
  knownPrefixes?: Prefixes;
  // The terms of the data that fit where something is typed.
  suggest?: Suggest;
  // The id of the element with its label.
  labelledBy?: string;
  autoFocus?: boolean;
};

const none: Prefixes = {};

// Ctrl/Cmd+Shift+F: reformat the whole query with sparql-formatter. A query it can't parse, which one of
// SPARQL 1.2 is too, is left as it is.
const formatQuery = (view: EditorView) => {
  try {
    const formatted = spfmt.format(view.state.doc.toString());
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: formatted } });
  } catch {
    // Not valid SPARQL (yet): the linter already says why.
  }
  return true;
};

// The parts that depend on the prefixes, swapped in a Compartment when those change.
const prefixExtensions = (options: CompletionOptions): Extension => [
  autocompletion({ override: completionSources(options) }),
  linter((view) => lintQuery(view.state.doc.toString(), options.prefixes)),
];

/**
 * A SPARQL query in a CodeMirror editor. It completes keywords, variables and prefixes, and through
 * `suggest` the graphs, subjects, predicates and values of the host's data. The first problem with the
 * query is marked, and a keyword is explained on hover.
 *
 * Tokens get CodeMirror's tok-* classes, coloured by style.css from the --st-code-* properties.
 */
export function SparqlEditor(props: SparqlEditorProps) {
  const { value, prefixes = none, knownPrefixes = none, labelledBy, autoFocus } = props;
  const parentRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const compartment = useRef(new Compartment());
  const canSuggest = props.suggest !== undefined;

  const change = useEffectEvent((text: string) => props.onChange?.(text));
  const leave = useEffectEvent((text: string) => props.onBlur?.(text));
  const run = useEffectEvent((text: string) => {
    if (!props.onRun) return false;
    props.onRun(text);
    return true;
  });
  const suggest = useEffectEvent<Suggest>(
    (request) => props.suggest?.(request) ?? Promise.resolve([]),
  );

  const extensions = useEffectEvent(() =>
    prefixExtensions({
      prefixes,
      knownPrefixes,
      ...(canSuggest && { suggest: (request) => suggest(request) }),
    }),
  );

  // The editor is created once, from the props at mount; later changes are applied by the
  // effects below.
  const createView = useEffectEvent(
    () =>
      new EditorView({
        parent: parentRef.current!,
        doc: value,
        extensions: [
          // Before the keys of basicSetup, where Ctrl+Enter adds a line.
          Prec.highest(
            keymap.of([{ key: "Mod-Enter", run: (view) => run(view.state.doc.toString()) }]),
          ),
          compartment.current.of(extensions()),
          basicSetup,
          sparql(),
          indentation,
          syntaxHighlighting(classHighlighter),
          keymap.of([indentWithTab, { key: "Mod-Shift-f", run: formatQuery }]),
          lintGutter(),
          keywordHover,
          EditorView.contentAttributes.of(labelledBy ? { "aria-labelledby": labelledBy } : {}),
          EditorView.updateListener.of(({ docChanged, state }) => {
            if (docChanged) change(state.doc.toString());
          }),
          EditorView.domEventHandlers({
            blur: (_event, view) => leave(view.state.doc.toString()),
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

  useEffect(() => {
    viewRef.current?.dispatch({ effects: compartment.current.reconfigure(extensions()) });
  }, [prefixes, knownPrefixes, canSuggest]);

  // A value from outside replaces the document, but not under the hands of who types in it.
  useEffect(() => {
    const view = viewRef.current;
    if (!view || view.hasFocus || view.state.doc.toString() === value) return;
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } });
  }, [value]);

  useEffect(() => {
    if (autoFocus) viewRef.current?.focus();
  }, [autoFocus]);

  return <div className="st-sparql-editor" ref={parentRef} />;
}
