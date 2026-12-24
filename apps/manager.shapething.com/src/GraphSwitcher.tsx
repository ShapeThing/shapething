import { Localized } from "@fluent/react";
import type { NamedNode } from "@rdfjs/types";
import { use, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { fileLabel, type Dataset, type DatasetGraphs } from "./dataset.ts";
import { favoritesOf } from "./favorites.ts";
import { byLabel, entriesOf, GraphSummary, matchesText, nameOf } from "./FileBrowser.tsx";

type GraphSwitcherProps = {
  dataset: Dataset;
  modelsPromise: Promise<DatasetGraphs>;
  // The open graph's path in the dataset.
  file: string;
  // What to call it while the dataset doesn't list it: a new graph, before its first save.
  fallback: string;
  onOpen: (file: NamedNode) => void;
};

// The open graph in the location: its label, in a field to search the dataset's other graphs in,
// listed below it as on the dataset's page, the favorites first, then its metadata.
export function GraphSwitcher({
  dataset,
  modelsPromise,
  file,
  fallback,
  onOpen,
}: GraphSwitcherProps) {
  const graphs = use(modelsPromise);
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  // What is typed; undefined while the field still has the open graph's label, and all graphs show.
  const [text, setText] = useState<string>();
  // The option the arrow keys are on; undefined until they are used, which is the open graph.
  const [active, setActive] = useState<number>();

  const entries = entriesOf(graphs);
  const favorites = open ? favoritesOf(dataset) : [];
  const pathOf = (graph: NamedNode) => fileLabel(graph, dataset);
  const opened = entries.find((entry) => pathOf(entry.file) === file);
  const isFavorite = (graph: NamedNode) => favorites.includes(pathOf(graph));
  const options = open
    ? entries
        .filter((entry) => matchesText(entry, text ?? "", dataset))
        .sort(
          (a, b) =>
            Number(isFavorite(b.file)) - Number(isFavorite(a.file)) ||
            Number(!!b.metadata) - Number(!!a.metadata) ||
            byLabel(a, b),
        )
    : [];
  const initial = text ? 0 : options.findIndex((entry) => pathOf(entry.file) === file);
  const current = Math.min(active ?? Math.max(initial, 0), options.length - 1);

  const choose = (graph: NamedNode | undefined) => {
    if (!graph) return;
    input.current?.blur();
    // The open graph itself: back to its start page from anywhere in it.
    if (pathOf(graph) === file) location.assign("#/");
    else onOpen(graph);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current + step + options.length) % Math.max(options.length, 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      choose(options[current]?.file);
    } else if (event.key === "Escape") {
      input.current?.blur();
    }
  };

  // The active option stays in view, from the open graph on.
  useEffect(() => {
    if (open) document.getElementById(`${id}-${current}`)?.scrollIntoView({ block: "nearest" });
  }, [id, open, current]);

  return (
    <span className="app-switcher">
      <Localized id="location-graph" attrs={{ "aria-label": true, title: true }}>
        <input
          ref={input}
          type="text"
          className="app-path__segment app-switcher__input"
          aria-current="page"
          autoComplete="off"
          spellCheck={false}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={`${id}-graphs`}
          aria-activedescendant={open && options.length > 0 ? `${id}-${current}` : undefined}
          value={text ?? (opened ? nameOf(opened) : fallback)}
          onFocus={() => setOpen(true)}
          // Typing replaces the label. On click: the mouse button's release would undo it on focus.
          onClick={(event) => text === undefined && event.currentTarget.select()}
          onBlur={() => {
            setOpen(false);
            setText(undefined);
            setActive(undefined);
          }}
          onChange={(event) => {
            setText(event.target.value);
            setActive(undefined);
          }}
          onKeyDown={onKeyDown}
        />
      </Localized>
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
        <path d="M4 6l4 4 4-4" />
      </svg>
      {open && (
        <div
          ref={(element) => element?.showPopover()}
          popover="manual"
          className="app-switcher__popover"
          // The field keeps the focus: losing it closes the list.
          onMouseDown={(event) => event.preventDefault()}
        >
          {options.length === 0 && (
            <p role="status">
              <Localized id="file-browser-no-match" />
            </p>
          )}
          <Localized
            id="file-browser"
            vars={{ dataset: dataset.name }}
            attrs={{ "aria-label": true }}
          >
            <ul id={`${id}-graphs`} role="listbox">
              {options.map((entry, index) => (
                <li
                  key={entry.file.value}
                  id={`${id}-${index}`}
                  role="option"
                  aria-selected={index === current}
                  className="file-browser__item"
                  data-favorite={isFavorite(entry.file) || undefined}
                  onMouseMove={() => index !== current && setActive(index)}
                  onClick={() => choose(entry.file)}
                >
                  <div className="file-browser__row file-browser__file">
                    <GraphSummary entry={entry} />
                  </div>
                </li>
              ))}
            </ul>
          </Localized>
        </div>
      )}
    </span>
  );
}
