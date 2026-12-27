import { Localized, useLocalization } from "@fluent/react";
import type { NamedNode } from "@rdfjs/types";
import { useId, useState } from "react";
import { fileGraph, fileLabel, type Dataset } from "./dataset.ts";
import { downloadGraph } from "./download.ts";
import { favoritesOf, saveFavorites } from "./favorites.ts";
import { GraphExistsError, renameGraph } from "./graphActions.ts";
import { ActionsMenu, ask, Dialog, DialogActions, useDialog } from "./manager/index.tsx";

type GraphMenuProps = {
  dataset: Dataset;
  file: NamedNode;
  // What the graph is called.
  name: string;
  // How many other graphs of the dataset refer to it.
  references: number;
  // Its graphs are to be listed again.
  onChanged: () => void;
  // By the message id that says what failed, with the error as { $error }.
  onError: (id: string, error: unknown) => void;
};

// What can be done with a graph of the dataset without opening it. A new name and a deletion are written
// right away, as a new graph is.
export function GraphMenu({ dataset, file, name, references, onChanged, onError }: GraphMenuProps) {
  const { l10n } = useLocalization();
  const [renaming, setRenaming] = useState(false);
  const path = fileLabel(file, dataset);

  const remove = async () => {
    const yes = await ask({
      title: l10n.getString("graph-delete-title", { name }),
      text: [
        l10n.getString("graph-delete-text", { path, kind: dataset.kind }),
        ...(references > 0
          ? [l10n.getString("graph-delete-references", { count: references })]
          : []),
      ].join(" "),
      action: l10n.getString("graph-delete"),
      isDestructive: true,
    });
    if (!yes) return;
    try {
      await dataset.deleteGraph(file);
      saveFavorites(
        dataset,
        favoritesOf(dataset).filter((other) => other !== path),
      );
    } catch (error) {
      onError("graph-delete-failed", error);
    }
    onChanged();
  };

  const rename = async (to: NamedNode) => {
    await renameGraph(dataset, file, to);
    saveFavorites(
      dataset,
      favoritesOf(dataset).map((other) => (other === path ? fileLabel(to, dataset) : other)),
    );
  };

  return (
    <ActionsMenu>
      <button
        type="button"
        className="st-button"
        onClick={() =>
          downloadGraph(dataset, file).catch((error: unknown) => onError("download-failed", error))
        }
      >
        <Localized id="download" />
      </button>
      <button type="button" className="st-button" onClick={() => setRenaming(true)}>
        <Localized id="graph-rename" />
      </button>
      <button type="button" className="st-button st-button--delete" onClick={remove}>
        <Localized id="graph-delete" />
      </button>
      {renaming && (
        <Dialog
          title={<Localized id="graph-rename-title" vars={{ name }} />}
          size="small"
          className="app-dialog"
          onClose={() => setRenaming(false)}
        >
          <RenameForm
            dataset={dataset}
            path={path}
            references={references}
            onRename={rename}
            onRenamed={onChanged}
          />
        </Dialog>
      )}
    </ActionsMenu>
  );
}

type RenameFormProps = {
  dataset: Dataset;
  path: string;
  references: number;
  onRename: (to: NamedNode) => Promise<void>;
  onRenamed: () => void;
};

function RenameForm({ dataset, path, references, onRename, onRenamed }: RenameFormProps) {
  const dialog = useDialog();
  const id = useId();
  const before = path.replace(/\.ttl$/, "");
  const [text, setText] = useState(before);
  const [error, setError] = useState<unknown>();
  const [renaming, setRenaming] = useState(false);
  const next = text.trim().replace(/\.ttl$/, "");
  const graph = fileGraph(dataset, next);

  const submit = async () => {
    setError(undefined);
    setRenaming(true);
    try {
      await onRename(graph);
      dialog?.close();
      onRenamed();
    } catch (error) {
      setError(error);
    } finally {
      setRenaming(false);
    }
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <label htmlFor={id}>
        <Localized id="graph-path" vars={{ kind: dataset.kind }} />
      </label>
      <input
        id={id}
        className="st-input"
        value={text}
        required
        // As a new graph's (newGraph.ttl), and no folder without a name.
        pattern="[A-Za-z0-9_.\-]+(/[A-Za-z0-9_.\-]+)*"
        spellCheck={false}
        data-autofocus
        aria-describedby={`${id}-iri`}
        onChange={(event) => {
          setText(event.target.value);
          dialog?.setDirty(event.target.value !== before);
        }}
      />
      <p id={`${id}-iri`} className="app-hint">
        <code>{graph.value}</code>
      </p>
      <p className="app-hint">
        <Localized id="graph-rename-hint" vars={{ count: references }} />
      </p>
      {error !== undefined && (
        <p className="app-error" role="alert">
          {error instanceof GraphExistsError ? (
            <Localized id="graph-exists" />
          ) : (
            <Localized
              id="save-failed"
              vars={{ error: error instanceof Error ? error.message : String(error) }}
            />
          )}
        </p>
      )}
      <DialogActions>
        <button
          type="submit"
          className="st-button st-button--primary"
          disabled={renaming || !next || next === before}
        >
          <Localized id="graph-rename" />
        </button>
      </DialogActions>
    </form>
  );
}
