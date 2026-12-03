import { Localized, useLocalization } from "@fluent/react";
import {
  type KeyboardEvent,
  Suspense,
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router";
import { useDataModel } from "../../data-model/dataModelContext.ts";
import { termKey } from "../../data-model/rdf.ts";
import { useCached } from "../../data-model/storeCache.ts";
import { ownLabel, placementOf, sourceLabel, useNavigation } from "../navigation/navigation.ts";
import { termTitle, useBestByLanguage, useTermLabel } from "../termLabel.ts";
import {
  matchingText,
  searchEntries,
  searchMatches,
  textMatches,
  type SearchEntry,
} from "./searchIndex.ts";
import "./search.css";

// A search over the whole data model, opened with its button or Ctrl+K (⌘K on a Mac) anywhere.
export function Search() {
  const [open, setOpen] = useState(false);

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

  return (
    <>
      <Localized id="search-open" attrs={{ "aria-label": true, title: true }}>
        <button type="button" className="st-manager__icon-button" onClick={() => setOpen(true)}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M3 10a7 7 0 1 0 14 0a7 7 0 1 0 -14 0" />
            <path d="M21 21l-6 -6" />
          </svg>
        </button>
      </Localized>
      {open && (
        // The index waits for the sidebar's navigation, which is usually there already.
        <Suspense fallback={null}>
          <SearchDialog onClose={() => setOpen(false)} />
        </Suspense>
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

  const entries = useMemo(() => searchEntries(dataModel, navigation), [dataModel, navigation]);
  const label = (entry: SearchEntry) =>
    termLabel(
      entry.term,
      entry.tab?.fallbackLabel?.(entry.term, dataModel.store, bestByLanguage, l10n),
    );
  const texts = useCached(textMatches(dataModel, query.trim()));
  const results = searchMatches(entries, query, (entry) => ({
    label: label(entry),
    iri: termTitle(entry.term, dataModel),
    text: texts.get(termKey(entry.term)),
  }));
  const current = Math.min(active, results.length - 1);

  const open = (entry: SearchEntry | undefined) => {
    if (!entry) return;
    dialog.current?.close();
    navigate(entry.path);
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
      onClose={onClose}
      // A click on the backdrop lands on the dialog itself.
      onClick={(event) => event.target === dialog.current && dialog.current.close()}
    >
      <div className="st-search__content">
        <div className="st-search__field">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="M3 10a7 7 0 1 0 14 0a7 7 0 1 0 -14 0" />
            <path d="M21 21l-6 -6" />
          </svg>
          <Localized id="search-input" attrs={{ placeholder: true, "aria-label": true }}>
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
        </div>
        {query.trim() && results.length === 0 && (
          <p className="st-search__empty">
            <Localized id="search-no-match" vars={{ query: query.trim() }} />
          </p>
        )}
        {results.length > 0 && (
          <ul id={`${id}-results`} role="listbox" className="st-search__results">
            {results.map((entry, index) => {
              const source = placementOf(dataModel, entry.term).source;
              const why = matchingText(label(entry), texts.get(termKey(entry.term)), query);
              return (
                <li
                  key={termKey(entry.term)}
                  id={`${id}-${index}`}
                  role="option"
                  aria-selected={index === current}
                  title={termTitle(entry.term, dataModel)}
                  onMouseMove={() => index !== current && setActive(index)}
                  onClick={() => open(entry)}
                >
                  <span
                    className={`st-search__icon st-search__icon--${icons[entry.kind]}`}
                    aria-hidden="true"
                  />
                  <span className="st-search__text">
                    <span className="st-search__label">{label(entry)}</span>
                    {entry.shape && (
                      <span className="st-search__shape">
                        <Localized id="search-in" vars={{ shape: termLabel(entry.shape) }} />
                      </span>
                    )}
                    {why && <span className="st-search__about">{why}</span>}
                  </span>
                  <span className="st-search__kind">
                    <Localized id={entry.kind} />
                  </span>
                  <span
                    className={
                      source ? "st-search__source" : "st-search__source st-search__source--own"
                    }
                  >
                    {source
                      ? sourceLabel(source, dataModel.prefixes)
                      : entry.origin === "managed" && ownLabel(dataModel)}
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

// The marker before a result, as the sidebar's rows have them (see .st-tree__icon).
const icons: Record<string, string> = {
  "kind-class": "class",
  "kind-class-and-shape": "class",
  "kind-shape": "shape",
  "kind-group": "group",
  "kind-property": "property",
  "kind-query": "query",
  "kind-rule": "query",
};
