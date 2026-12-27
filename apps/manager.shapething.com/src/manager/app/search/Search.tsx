import { closeDialog, isLeaving } from "@shapething/shacl-renderer";
import { Localized, useLocalization } from "@fluent/react";
import {
  type KeyboardEvent,
  Suspense,
  use,
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router";
import { searchTopics, type TopicMatch } from "../../about/searchTopics.ts";
import { CloseIcon } from "../Dialog.tsx";
import "../overlay.css";
import { aboutLink } from "../paths.ts";
import { useDataModel } from "../../data-model/dataModelContext.ts";
import { termKey } from "../../data-model/rdf.ts";
import { useCached } from "../../data-model/storeCache.ts";
import { useShapesGraphs } from "../../hierarchy/shapesGraphs.ts";
import { useGraphLens } from "../graphLens.tsx";
import { markOf, placementOf, useNavigation } from "../navigation/navigation.ts";
import { termTitle, useBestByLanguage, useTermLabel } from "../termLabel.ts";
import {
  classMembers,
  matchingText,
  noResources,
  prepareSearch,
  queryWords,
  resourceEntries,
  searchEntries,
  searchMatches,
  textMatches,
  type SearchEntry,
} from "./searchIndex.ts";
import { SearchContainerContext } from "./searchContainer.ts";
import "./search.css";

// A search over the whole data model, opened with its button or Ctrl+K (⌘K on a Mac) anywhere. The
// button is where the host asks for it (SearchContainerContext), else here.
export function Search() {
  const [open, setOpen] = useState(false);
  const container = use(SearchContainerContext);
  const dataModel = useDataModel();
  // The shapes that describe the data, while the data side is open: their hierarchies give the
  // search its resources (see resourceEntries). Undefined on the data model's side, which searches
  // its classes and shapes.
  const { lens } = useGraphLens();
  const shapesContext = useShapesGraphs();
  const shapes = lens === "data" ? shapesContext : undefined;

  // Ready before the first letter: the text index of a large data model takes a while to make.
  useEffect(() => {
    const prepare = () => void prepareSearch(dataModel, shapes);
    if (typeof requestIdleCallback === "undefined") {
      const timeout = setTimeout(prepare, 500);
      return () => clearTimeout(timeout);
    }
    const idle = requestIdleCallback(prepare, { timeout: 5000 });
    return () => cancelIdleCallback(idle);
  }, [dataModel, shapes]);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.ctrlKey || event.metaKey)) return;
      if (event.altKey || event.shiftKey) return;
      event.preventDefault();
      setOpen(true);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const button = (
    <Localized
      id={shapes ? "search-open-data" : "search-open"}
      attrs={{ "aria-label": true, title: true }}
    >
      <button type="button" className="st-manager__icon-button" onClick={() => setOpen(true)}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M3 10a7 7 0 1 0 14 0a7 7 0 1 0 -14 0" />
          <path d="M21 21l-6 -6" />
        </svg>
      </button>
    </Localized>
  );

  return (
    <>
      {container ? createPortal(button, container) : button}
      {/* On the body, not here: the dialog would otherwise sit in the sidebar's bar (where this is
          rendered), leaving it non-empty and showing it as an empty block. */}
      {open &&
        createPortal(
          // The index waits for the sidebar's navigation, which is usually there already.
          <Suspense fallback={null}>
            <SearchDialog onClose={() => setOpen(false)} />
          </Suspense>,
          document.body,
        )}
    </>
  );
}

function SearchDialog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const dataModel = useDataModel();
  const navigation = useNavigation();
  const navigate = useNavigate();
  const termLabel = useTermLabel();
  const bestByLanguage = useBestByLanguage();
  const { l10n } = useLocalization();
  const id = useId();
  const [text, setText] = useState("");
  const query = useDeferredValue(text);
  const [active, setActive] = useState(0);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const members = useCached(classMembers(dataModel));
  // A data graph's resources, from its shapes graphs' hierarchies (resourceEntries). A data model
  // searches its classes and shapes instead, and has no resources.
  const { lens } = useGraphLens();
  const shapesContext = useShapesGraphs();
  const shapes = lens === "data" ? shapesContext : undefined;
  const shapesStore = shapes && use(shapes);
  const resources = useCached(shapesStore ? resourceEntries(dataModel, shapesStore) : noResources);
  const entries = useMemo(
    () => [...searchEntries(dataModel, navigation, members), ...resources],
    [dataModel, navigation, members, resources],
  );
  const label = (entry: SearchEntry) =>
    entry.labels
      ? (bestByLanguage(entry.labels)?.value ?? termLabel(entry.term))
      : termLabel(
          entry.term,
          entry.tab?.fallbackLabel?.(entry.term, dataModel.store, bestByLanguage, l10n),
        );
  // Each entry's label and IRI once, and a class's property or individual's only when asked: RDA
  // has tens of thousands of those.
  const names = useMemo(() => {
    const made = new Map<number, { label: string; iri: string }>();
    return (entry: SearchEntry, index: number) => {
      let name = made.get(index);
      if (!name)
        made.set(index, (name = { label: label(entry), iri: termTitle(entry.term, dataModel) }));
      return name;
    };
  }, [entries, termLabel, bestByLanguage, l10n, dataModel]);
  const texts = useCached(textMatches(dataModel, query.trim()));
  const words = queryWords(query);
  const matches = searchMatches(entries, query, (entry, index) => {
    const text = texts.get(termKey(entry.term));
    // A class's property or individual is found by a text of its own (its labels are in the text
    // index), or else by its IRI.
    if (entry.ofClass && text === undefined) {
      const iri = entry.term.value.toLowerCase();
      if (!words.every((word) => iri.includes(word))) return undefined;
    }
    return { ...names(entry, index), text };
  });
  // The explanations of the building blocks too: before the rest where one is called what was typed.
  const about = searchTopics(query, (message) => l10n.getString(message));
  const results: Result[] = [
    ...about.filter(({ isTitle }) => isTitle),
    ...matches,
    ...about.filter(({ isTitle }) => !isTitle),
  ];
  const current = Math.min(active, results.length - 1);

  const open = (result: Result | undefined) => {
    if (!result || !dialog.current || isLeaving(dialog.current)) return;
    void closeDialog(dialog.current);
    navigate("topic" in result ? aboutLink(result.topic.id) : result.path);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current + step + results.length) % Math.max(results.length, 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      open(results[current]);
    }
  };

  // The active option stays in view while moving through the list with the arrow keys.
  useEffect(() => {
    document.getElementById(`${id}-${current}`)?.scrollIntoView({ block: "nearest" });
  }, [id, current]);

  return (
    <dialog
      ref={dialog}
      className="st-modal st-search"
      onCancel={(event) => {
        event.preventDefault();
        void closeDialog(dialog.current);
      }}
      onClose={(event) => {
        if (!isLeaving(event.currentTarget)) onClose();
      }}
      // A click on the backdrop lands on the dialog itself.
      onClick={(event) => event.target === dialog.current && void closeDialog(dialog.current)}
    >
      <div className="st-search__content">
        <div className="st-search__field">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="M3 10a7 7 0 1 0 14 0a7 7 0 1 0 -14 0" />
            <path d="M21 21l-6 -6" />
          </svg>
          <Localized
            id={shapes ? "search-input-data" : "search-input"}
            attrs={{ placeholder: true, "aria-label": true }}
          >
            <input
              type="text"
              className="st-search__input"
              autoFocus
              autoComplete="off"
              spellCheck={false}
              role="combobox"
              aria-expanded={results.length > 0}
              aria-controls={`${id}-results`}
              aria-activedescendant={results.length > 0 ? `${id}-${current}` : undefined}
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
            />
          </Localized>
          <Localized id="close" attrs={{ "aria-label": true }}>
            <button
              type="button"
              className="st-icon-button"
              onClick={() => void closeDialog(dialog.current)}
            >
              <CloseIcon />
            </button>
          </Localized>
        </div>
        {query.trim() && results.length === 0 && (
          <p className="st-search__empty">
            <Localized id="search-no-match" vars={{ query: query.trim() }} />
          </p>
        )}
        {results.length > 0 && (
          <ul id={`${id}-results`} role="listbox" className="st-search__results">
            {results.map((result, index) => {
              const option = {
                id: `${id}-${index}`,
                role: "option",
                "aria-selected": index === current,
                onMouseMove: () => index !== current && setActive(index),
                onClick: () => open(result),
              };
              if ("topic" in result) {
                const { topic, title, about } = result;
                return (
                  <li key={`about ${topic.id}`} {...option}>
                    <svg
                      className="st-search__help"
                      viewBox="0 0 24 24"
                      width="14"
                      height="14"
                      aria-hidden="true"
                    >
                      <circle cx="12" cy="12" r="9" />
                      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7M12 16.5v.01" />
                    </svg>
                    <span className="st-search__text">
                      <span className="st-search__label">{title}</span>
                      {about && <span className="st-search__about">{about}</span>}
                    </span>
                    <span className="st-search__kind">
                      <Localized id="kind-explanation" />
                    </span>
                    <span />
                  </li>
                );
              }
              const entry = result;
              const source = placementOf(dataModel, entry.term).source;
              const why = matchingText(label(entry), texts.get(termKey(entry.term)), query);
              return (
                <li key={termKey(entry.term)} {...option} title={termTitle(entry.term, dataModel)}>
                  <span
                    className={`st-search__icon st-search__icon--${iconOf(entry)}`}
                    aria-hidden="true"
                  />
                  <span className="st-search__text">
                    <span className="st-search__label">{label(entry)}</span>
                    {entry.parent && (
                      <span className="st-search__shape">
                        <Localized id="search-in" vars={{ shape: termLabel(entry.parent) }} />
                      </span>
                    )}
                    {why && <span className="st-search__about">{why}</span>}
                  </span>
                  <span className="st-search__kind">
                    <Localized id={entry.kind} />
                  </span>
                  <span
                    className={
                      entry.origin === "managed"
                        ? "st-search__source st-search__source--own"
                        : "st-search__source"
                    }
                  >
                    {markOf(entry.term, { origin: entry.origin, source }, dataModel)?.label}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <footer className="st-search__footer" aria-hidden="true">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> <Localized id="search-hint-move" />
          </span>
          <span>
            <kbd>↵</kbd> <Localized id="search-hint-open" />
          </span>
          <span>
            <kbd>Esc</kbd> <Localized id="search-hint-close" />
          </span>
        </footer>
      </div>
    </dialog>
  );
}

type Result = SearchEntry | TopicMatch;

// The marker before a result, as the sidebar's rows have them (see .st-tree__icon).
const icons: Record<string, string> = {
  "kind-class": "class",
  "kind-class-and-shape": "class",
  "kind-shape": "shape",
  "kind-group": "group",
  "kind-property": "property",
  "kind-query": "query",
  "kind-rule": "query",
  "kind-individual": "individual",
  "kind-resource": "individual",
};

// A class's property (no list tab, unlike a shape's) is OWL's.
const iconOf = (entry: SearchEntry) =>
  entry.kind === "kind-property" && !entry.tab ? "owl-property" : icons[entry.kind];
