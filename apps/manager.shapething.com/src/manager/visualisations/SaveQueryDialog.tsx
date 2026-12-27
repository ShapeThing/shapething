import { Localized } from "@fluent/react";
import type { NamedNode } from "@rdfjs/types";
import { use, useId, useState } from "react";
import { Dialog, DialogActions, useDialog } from "../app/Dialog.tsx";
import type { GraphSuggestion } from "../app/graphSuggestions.ts";
import { InterfaceLanguageContext } from "../l10n/L10nProvider.tsx";
import { saveKinds, type QueryToSave, type SaveKind } from "./saveQuery.ts";

// Where a query can be saved.
export type SaveQuery = {
  // The host's graphs of queries.
  graphs: GraphSuggestion[];
  // Saves it in one of those, or in a new one at a path, and opens it there.
  save: (query: QueryToSave, where: { graph: NamedNode } | { path: string }) => Promise<void>;
};

type SaveQueryDialogProps = SaveQuery & { text: string; onClose: () => void };

export function SaveQueryDialog({ onClose, ...props }: SaveQueryDialogProps) {
  return (
    <Dialog title={<Localized id="query-save-title" />} size="small" onClose={onClose}>
      <SaveQueryForm {...props} />
    </Dialog>
  );
}

// The message id of each.
const kindLabel = (kind: SaveKind) =>
  kind === "query" ? "query-save-as-query" : kind === "chart" ? "kind-bar-chart" : `kind-${kind}`;

function SaveQueryForm({ text, graphs, save }: Omit<SaveQueryDialogProps, "onClose">) {
  const dialog = useDialog()!;
  const interfaceLanguage = use(InterfaceLanguageContext);
  const id = useId();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<SaveKind>("query");
  // The IRI of the graph; empty for a new one.
  const [graph, setGraph] = useState(graphs[0]?.iri.value ?? "");
  const [path, setPath] = useState("visualisations");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  const submit = async () => {
    setError(undefined);
    setSaving(true);
    dialog.setDirty(false);
    try {
      const existing = graphs.find(({ iri }) => iri.value === graph);
      await save(
        { name: name.trim(), language: interfaceLanguage.split("-")[0]!, text, kind },
        existing ? { graph: existing.iri } : { path: path.trim() },
      );
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
      dialog.setDirty(true);
      setSaving(false);
    }
  };

  return (
    <form
      className="st-save-query"
      onChange={() => dialog.setDirty(true)}
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <label htmlFor={`${id}-name`}>
        <Localized id="query-save-name" />
      </label>
      <input
        id={`${id}-name`}
        className="st-input"
        value={name}
        required
        // Not only spaces.
        pattern=".*\S.*"
        data-autofocus
        onChange={(event) => setName(event.target.value)}
      />
      <label htmlFor={`${id}-kind`}>
        <Localized id="query-save-as" />
      </label>
      <div className="st-select-wrapper">
        <select
          id={`${id}-kind`}
          className="st-select"
          value={kind}
          onChange={(event) => setKind(event.target.value as SaveKind)}
        >
          {saveKinds.map((each) => (
            <Localized key={each} id={kindLabel(each)}>
              <option value={each} />
            </Localized>
          ))}
        </select>
        <span className="st-select-arrow" aria-hidden="true" />
      </div>
      {kind !== "query" && (
        <p className="st-save-query__hint">
          <Localized id="query-save-chart-hint" />
        </p>
      )}
      {graphs.length > 0 && (
        <>
          <label htmlFor={`${id}-graph`}>
            <Localized id="query-save-in" />
          </label>
          <div className="st-select-wrapper">
            <select
              id={`${id}-graph`}
              className="st-select"
              value={graph}
              onChange={(event) => setGraph(event.target.value)}
            >
              {graphs.map(({ iri, label }) => (
                <option key={iri.value} value={iri.value}>
                  {label ?? iri.value}
                </option>
              ))}
              <Localized id="query-save-new-graph">
                <option value="" />
              </Localized>
            </select>
            <span className="st-select-arrow" aria-hidden="true" />
          </div>
        </>
      )}
      {!graph && (
        <>
          <label htmlFor={`${id}-path`}>
            <Localized id="query-save-path" />
          </label>
          <input
            id={`${id}-path`}
            className="st-input"
            value={path}
            required
            pattern="[A-Za-z0-9_.\-]+(/[A-Za-z0-9_.\-]+)*"
            spellCheck={false}
            onChange={(event) => setPath(event.target.value)}
          />
          <p className="st-save-query__hint">
            <Localized id="query-save-path-hint" />
          </p>
        </>
      )}
      {error && (
        <p className="st-save-query__error" role="alert">
          {error}
        </p>
      )}
      <DialogActions>
        <button type="submit" className="st-button st-button--primary" disabled={saving}>
          <Localized id={saving ? "saving" : "save"} />
        </button>
      </DialogActions>
    </form>
  );
}
