import { Localized } from "@fluent/react";
import type { NamedNode } from "@rdfjs/types";
import { use } from "react";
import type { Dataset, DatasetGraphs } from "./dataset.ts";
import { describedBy, entriesOf, nameOf, typesOf } from "./FileBrowser.tsx";
import { useAppLanguage } from "./language.tsx";
import { DependencyGraph } from "./manager/index.tsx";

// The prefixes the graphs' sources declare, read once for each time the dataset is listed: only this
// page needs them, and a folder's files are parsed for them.
const prefixes = new WeakMap<DatasetGraphs, Promise<Record<string, string>>>();

function prefixesOf(dataset: Dataset, graphs: DatasetGraphs) {
  let read = prefixes.get(graphs);
  if (!read) {
    read = Promise.all(
      entriesOf(graphs).map(({ file }) => dataset.prefixes(file).catch(() => ({}))),
    ).then((all) => Object.assign({}, ...all) as Record<string, string>);
    prefixes.set(graphs, read);
  }
  return read;
}

type DependencyPageProps = {
  dataset: Dataset;
  modelsPromise: Promise<DatasetGraphs>;
  onOpen: (file: NamedNode) => void;
};

// How the graphs of the dataset depend on each other, drawn as a graph that fills the page.
export function DependencyPage({ dataset, modelsPromise, onOpen }: DependencyPageProps) {
  const graphs = use(modelsPromise);
  const { languages } = useAppLanguage();

  return (
    <main className="app-dependencies">
      <DependencyGraph
        graphs={entriesOf(graphs).map((entry) => ({
          file: entry.file,
          iri: describedBy(entry)?.iri ?? entry.file,
          name: nameOf(entry),
          types: typesOf(entry).map(({ type }) => type),
        }))}
        dependencies={graphs.dependencies}
        prefixes={use(prefixesOf(dataset, graphs))}
        exportName={dataset.name}
        languages={languages}
        onOpen={onOpen}
      />
      <ul className="app-dependencies__legend">
        {(["imports", "shapes", "uses"] as const).map((kind) => (
          <li key={kind}>
            <svg viewBox="0 0 28 8" width="28" height="8" aria-hidden="true" data-kind={kind}>
              <path d="M0 4h28" />
            </svg>
            <Localized id={`dependencies-${kind}`} />
          </li>
        ))}
        <li>
          <span className="app-dependencies__count">12</span>
          <Localized id="dependencies-count" />
        </li>
      </ul>
    </main>
  );
}
