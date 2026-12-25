import { useLocalization } from "@fluent/react";
import type { NamedNode } from "@rdfjs/types";
import { ShaclRenderer, type SubmitResult } from "@shapething/shacl-renderer";
import { useRef, useState, type FocusEvent, type KeyboardEvent } from "react";
import { useRendererProps } from "../app/rendererProps.ts";
import { useCommit, useDataModel } from "../data-model/dataModelContext.ts";
import { factory, type Resource } from "../data-model/rdf.ts";
import { prefixLines } from "./queryWithPrefixes.ts";
import { queryFormOf, savedQuery, withQueryText } from "./queryText.ts";
import { visualisationShapes } from "./shapes.ts";

// The shape of the form, by the property the text is in: sh:select or sh:construct.
const formShape = (form: NamedNode) =>
  factory.namedNode(
    `http://shapething.com/manager/visualisations#${form.value.replace(/^.*#/, "")}Text`,
  );

// The text of a saved query, edited on its page: the renderer's form for sh:select or sh:construct
// alone, with Run as its submit button. Leaving the editor keeps the text among the pending changes too.
// `onRun`: Run was asked for a text that did not change; a changed one is run for the change.
export function QueryEditor({ term, onRun }: { term: Resource; onRun: () => void }) {
  const dataModel = useDataModel();
  const { store } = dataModel;
  const commit = useCommit();
  const saved = savedQuery(store, term);
  const text = saved?.text ?? "";
  const property = saved?.form ?? queryFormOf("");

  // The form keeps its own copy of the data, so it starts over when the text changes from outside,
  // such as by Cancel, but not for its own edit: that would lose the cursor and the undo history.
  const [form, setForm] = useState<{ text: string; edit?: string; version: number }>({
    text,
    version: 0,
  });
  if (form.text !== text) {
    setForm({ text, version: form.edit === text ? form.version : form.version + 1 });
  }

  const asked = useRef(false);
  const submit = ({ dataGraph }: SubmitResult) => {
    const next = dataGraph.getQuads(term, property)[0]?.object.value ?? "";
    const run = asked.current;
    asked.current = false;
    if (next === text) {
      if (run) onRun();
      return;
    }
    setForm((form) => ({ ...form, edit: next }));
    // Only the text: the rest of the form's copy may be behind the data model by now.
    commit(withQueryText(dataModel, term, next));
  };

  const onBlur = ({ currentTarget, relatedTarget }: FocusEvent<HTMLElement>) => {
    // Not for a move within the form, nor for another window.
    if (currentTarget.contains(relatedTarget) || currentTarget.contains(document.activeElement)) {
      return;
    }
    currentTarget.querySelector("form")?.requestSubmit();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return;
    // Before the editor, which would add a line.
    event.preventDefault();
    event.stopPropagation();
    asked.current = true;
    event.currentTarget.querySelector("form")?.requestSubmit();
  };

  return (
    <div className="st-query-editor" onBlur={onBlur} onKeyDownCapture={onKeyDown}>
      <QueryForm
        // The prefixes too: the editor completes them, and reports the ones it doesn't know.
        // And the property, which changes when a SELECT query is made a CONSTRUCT one.
        key={`${form.version} ${property.value} ${prefixLines(store, term).join(" ")}`}
        term={term}
        property={property}
        onSubmit={submit}
        onRun={() => (asked.current = true)}
      />
    </div>
  );
}

type QueryFormProps = {
  term: Resource;
  property: NamedNode;
  onSubmit: (result: SubmitResult) => void;
  onRun: () => void;
};

function QueryForm({ term, property, onSubmit, onRun }: QueryFormProps) {
  const { l10n } = useLocalization();
  const { store } = useDataModel();
  // As it is when the form starts: another graph would start it over.
  const [dataGraph] = useState(store);
  const [nodeShape] = useState(() => formShape(property));
  const props = useRendererProps({ shapesGraph: visualisationShapes(), nodeShape });
  return (
    <ShaclRenderer
      {...props}
      mode="edit"
      dataGraph={dataGraph}
      focusNode={term}
      enableMissingShapesGeneration={false}
      settleTimeout={0}
      onSubmit={onSubmit}
      formActions={
        // In the renderer's form, whose own strings don't have the manager's.
        <button
          type="submit"
          className="st-button st-button--primary"
          title={l10n.getString("query-run-hint")}
          onClick={onRun}
        >
          {l10n.getString("query-run")}
        </button>
      }
    />
  );
}
