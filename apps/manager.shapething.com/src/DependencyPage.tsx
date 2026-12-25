import { Localized } from "@fluent/react";
import type { NamedNode } from "@rdfjs/types";
import { use, useState } from "react";
import type { Dataset, DatasetGraphs } from "./dataset.ts";
import { describedBy, entriesOf, nameOf, typesOf } from "./FileBrowser.tsx";
import { useAppLanguage } from "./language.tsx";
import { DependencyGraph, dependencyParts, type DependencyPart } from "./manager/index.tsx";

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

// What is hidden is in the page's URL, as hide=uses,elsewhere: a reload, Back and a shared link show
// the same.
const readHidden = () => {
  const names = new URLSearchParams(location.search).get("hide")?.split(",") ?? [];
  return dependencyParts.filter((part) => names.includes(part));
};

function writeHidden(hidden: DependencyPart[]) {
  const search = new URLSearchParams(location.search);
  if (hidden.length) search.set("hide", hidden.join(","));
  else search.delete("hide");
  const query = search.toString().replaceAll("%2C", ",").replaceAll("%3A", ":");
  history.replaceState(history.state, "", `${location.pathname}?${query}`);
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
  const [hidden, setHidden] = useState(readHidden);
  const toggle = (part: DependencyPart) => {
    const next = hidden.includes(part)
      ? hidden.filter((other) => other !== part)
      : [...hidden, part];
    writeHidden(next);
    setHidden(next);
  };

  // Not the dataset's metadata: it is about the dataset, not one of the graphs that build on each other.
  const isMetadata = (graph: NamedNode) => graphs.metadata.some(({ file }) => file.equals(graph));

  return (
    <main className="app-dependencies">
      <DependencyGraph
        graphs={entriesOf(graphs)
          .filter(({ file }) => !isMetadata(file))
          .map((entry) => ({
            file: entry.file,
            iri: describedBy(entry)?.iri ?? entry.file,
            name: nameOf(entry),
            types: typesOf(entry).map(({ type }) => type),
          }))}
        dependencies={graphs.dependencies.filter(
          ({ from, to }) => !isMetadata(from) && !isMetadata(to),
        )}
        prefixes={use(prefixesOf(dataset, graphs))}
        hidden={hidden}
        exportName={dataset.name}
        languages={languages}
        onOpen={onOpen}
      />
      <Localized id="dependencies-show" attrs={{ "aria-label": true }}>
        <ul className="app-dependencies__legend">
          {dependencyParts.map((part) => (
            <li key={part}>
              <label>
                <input
                  type="checkbox"
                  checked={!hidden.includes(part)}
                  onChange={() => toggle(part)}
                />
                <PartMark part={part} />
                <Localized id={`dependencies-${part}`} />
              </label>
            </li>
          ))}
        </ul>
      </Localized>
    </main>
  );
}

// A part as the graph draws it.
function PartMark({ part }: { part: DependencyPart }) {
  return (
    <svg viewBox="0 0 28 12" width="28" height="12" aria-hidden="true" data-part={part}>
      {part === "elsewhere" ? (
        <rect x="0.5" y="0.5" width="27" height="11" rx="3" />
      ) : (
        <path d="M0 6h28" />
      )}
    </svg>
  );
}
