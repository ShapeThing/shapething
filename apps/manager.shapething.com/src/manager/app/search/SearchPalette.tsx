import { closeDialog, isLeaving } from "@shapething/shacl-renderer";
import { Localized } from "@fluent/react";
import type { ReactLocalization } from "@fluent/react";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { searchTopics, type TopicMatch } from "../../about/searchTopics.ts";
import { CloseIcon } from "../Dialog.tsx";
import "../overlay.css";
import "./search.css";

// A result as its row shows it.
export type PaletteResult = {
  key: string;
  title?: string;
  // The marker before it (.st-search__icon), or the question mark of an explanation.
  icon: string;
  label: string;
  // What it is part of, such as a property's shape.
  parent?: string;
  // The text that was found, when the label is not.
  about?: string;
  // A message id.
  kind: string;
  // Where it comes from, and whether that is the open graph itself.
  source?: string;
  isOwn?: boolean;
  open: () => void;
};

// The explanations of the building blocks among what was found: before the rest where one is called what
// was typed, else after it.
export function withTopics(
  query: string,
  l10n: ReactLocalization,
  results: PaletteResult[],
  openTopic: (id: string) => void,
): PaletteResult[] {
  const topics = searchTopics(query, (message) => l10n.getString(message));
  const result = ({ topic, title, about }: TopicMatch): PaletteResult => ({
    key: `about ${topic.id}`,
    icon: "help",
    label: title,
    about,
    kind: "kind-explanation",
    open: () => openTopic(topic.id),
  });
  return [
    ...topics.filter(({ isTitle }) => isTitle).map(result),
    ...results,
    ...topics.filter(({ isTitle }) => !isTitle).map(result),
  ];
}

// Opens a search with its button or Ctrl+K (⌘K on a Mac) anywhere. `message`: what it searches.
export function SearchButton({ message, onOpen }: { message: string; onOpen: () => void }) {
  const open = useRef(onOpen);
  useEffect(() => {
    open.current = onOpen;
  });
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.ctrlKey || event.metaKey)) return;
      if (event.altKey || event.shiftKey) return;
      event.preventDefault();
      open.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
  return (
    <Localized id={message} attrs={{ "aria-label": true, title: true }}>
      <button type="button" className="st-manager__icon-button" onClick={onOpen}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M3 10a7 7 0 1 0 14 0a7 7 0 1 0 -14 0" />
          <path d="M21 21l-6 -6" />
        </svg>
      </button>
    </Localized>
  );
}

type SearchPaletteProps = {
  // The message of the field.
  message: string;
  text: string;
  onText: (text: string) => void;
  // What the results are of: `text`, or what it was just before.
  query: string;
  // Undefined while what is searched still loads.
  results: PaletteResult[] | undefined;
  // For a source as long as a graph's name.
  hasWideSources?: boolean;
  // Has a switch to search all graphs, not only the open one.
  everywhere?: { isOn: boolean; onToggle: () => void };
  onClose: () => void;
};

// The dialog of a search: a field with what it finds below it, to go through with the arrow keys. Open
// from mount.
export function SearchPalette({
  message,
  text,
  onText,
  query,
  results: found,
  hasWideSources = false,
  everywhere,
  onClose,
}: SearchPaletteProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const [active, setActive] = useState(0);
  const results = found ?? [];
  const current = Math.min(active, results.length - 1);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const open = (result: PaletteResult | undefined) => {
    if (!result || !dialog.current || isLeaving(dialog.current)) return;
    void closeDialog(dialog.current);
    result.open();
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
          <Localized id={message} attrs={{ placeholder: true, "aria-label": true }}>
            <input
              ref={input}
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
                onText(event.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
            />
          </Localized>
          {everywhere && (
            <div className="st-manager__filter-chips">
              <button
                type="button"
                aria-pressed={everywhere.isOn}
                onClick={() => {
                  everywhere.onToggle();
                  setActive(0);
                  // To go on typing, or through what it finds now.
                  input.current?.focus();
                }}
              >
                <Localized id="search-everywhere" />
              </button>
            </div>
          )}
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
            {found ? (
              <Localized id="search-no-match" vars={{ query: query.trim() }} />
            ) : (
              <Localized id="loading" />
            )}
          </p>
        )}
        {results.length > 0 && (
          <ul
            id={`${id}-results`}
            role="listbox"
            className={
              hasWideSources
                ? "st-search__results st-search__results--wide-sources"
                : "st-search__results"
            }
          >
            {results.map((result, index) => (
              <li
                key={result.key}
                id={`${id}-${index}`}
                role="option"
                aria-selected={index === current}
                title={result.title}
                onMouseMove={() => index !== current && setActive(index)}
                onClick={() => open(result)}
              >
                {result.icon === "help" ? (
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
                ) : (
                  <span
                    className={`st-search__icon st-search__icon--${result.icon}`}
                    aria-hidden="true"
                  />
                )}
                <span className="st-search__text">
                  <span className="st-search__label">{result.label}</span>
                  {result.parent && (
                    <span className="st-search__shape">
                      <Localized id="search-in" vars={{ shape: result.parent }} />
                    </span>
                  )}
                  {result.about && <span className="st-search__about">{result.about}</span>}
                </span>
                <span className="st-search__kind">
                  <Localized id={result.kind} />
                </span>
                <span
                  className={
                    result.isOwn ? "st-search__source st-search__source--own" : "st-search__source"
                  }
                  title={hasWideSources ? result.source : undefined}
                >
                  {result.source}
                </span>
              </li>
            ))}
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
export const kindIcons: Record<string, string> = {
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
