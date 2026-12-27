import { Localized, useLocalization } from "@fluent/react";
import { useId, useState, type KeyboardEvent } from "react";
import type { GraphType } from "./dataset.ts";
import { graphKindMessage, GraphTypeChips } from "./manager/index.tsx";

// What is typed to search graphs by, without the types in it that are still being typed (type:sha).
export const searchedText = (text: string) => text.replace(/(^|\s)type:\S*/gi, " ").trim();

type GraphFilterProps = {
  text: string;
  onText: (text: string) => void;
  // The types there are to filter by, by key; undefined for that of a graph without one.
  types: Map<string, GraphType | undefined>;
  chosen: string[];
  onChosen: (keys: string[]) => void;
};

// One field for both ways to find a graph: what is typed searches them, and the types it matches are offered
// below it: by the word being typed, or all of them after type:. A chosen type is a chip in the field, to take
// away again.
export function GraphFilter({ text, onText, types, chosen, onChosen }: GraphFilterProps) {
  const { l10n } = useLocalization();
  const id = useId();
  const [open, setOpen] = useState(false);
  // The option the arrow keys are on: none at first, as Enter is not needed to search; the first after type:.
  const [active, setActive] = useState(-1);

  const labelOf = (type?: GraphType) => {
    if (!type) return l10n.getString("named-graph");
    const kind = graphKindMessage(type.type, type.metadata);
    return kind ? l10n.getString(kind) : (type.label ?? type.type.value);
  };
  const word = /\S*$/.exec(text)![0];
  const isQualified = /^type:/i.test(word);
  const typed = word.replace(/^type:/i, "").toLowerCase();
  // With one type there is nothing to choose.
  const options =
    open && types.size > 1
      ? [...types].filter(
          ([key, type]) => !chosen.includes(key) && labelOf(type).toLowerCase().includes(typed),
        )
      : [];
  const current = Math.min(isQualified ? Math.max(active, 0) : active, options.length - 1);

  const choose = (key: string) => {
    onChosen([...chosen, key]);
    // The word was typed to find the type.
    onText(text.slice(0, text.length - word.length));
    setActive(-1);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && types.size > 1) {
      event.preventDefault();
      setOpen(true);
      if (options.length === 0) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive(current < 0 && step < 0 ? options.length - 1 : (current + step) % options.length);
    } else if (event.key === "Enter" && options[current]) {
      event.preventDefault();
      choose(options[current][0]);
    } else if (event.key === "Escape" && options.length > 0) {
      // Closes the list first; the browser's own Escape empties the field.
      event.preventDefault();
      setOpen(false);
      setActive(-1);
    } else if (event.key === "Backspace" && !event.currentTarget.selectionEnd) {
      // With nothing before the cursor: the last chip is what it is behind.
      onChosen(chosen.slice(0, -1));
    }
  };

  return (
    <div className="graph-filter">
      <div className="graph-filter__field">
        {chosen.map((key) => (
          <Localized
            key={key}
            id="file-browser-type-remove"
            vars={{ type: labelOf(types.get(key)) }}
            attrs={{ title: true, "aria-label": true }}
          >
            <button
              type="button"
              className="graph-filter__type"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onChosen(chosen.filter((other) => other !== key))}
            >
              <TypeChip type={types.get(key)} />
            </button>
          </Localized>
        ))}
        <Localized id="file-browser-search" attrs={{ placeholder: true, "aria-label": true }}>
          <input
            type="search"
            className="graph-filter__input"
            autoComplete="off"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={options.length > 0}
            aria-controls={`${id}-types`}
            aria-activedescendant={current >= 0 ? `${id}-${current}` : undefined}
            value={text}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onBlur={() => {
              setOpen(false);
              setActive(-1);
            }}
            onChange={(event) => {
              onText(event.target.value);
              setOpen(true);
              setActive(-1);
            }}
            onKeyDown={onKeyDown}
          />
        </Localized>
      </div>
      {options.length > 0 && (
        <Localized id="file-browser-types" attrs={{ "aria-label": true }}>
          <ul id={`${id}-types`} role="listbox" className="st-combo-results">
            {options.map(([key, type], index) => (
              <li
                key={key}
                id={`${id}-${index}`}
                role="option"
                aria-selected={index === current}
                className="st-combo-result"
                // The field keeps the focus: losing it closes the list.
                onMouseDown={(event) => event.preventDefault()}
                onMouseMove={() => index !== current && setActive(index)}
                onClick={() => choose(key)}
              >
                <TypeChip type={type} />
              </li>
            ))}
          </ul>
        </Localized>
      )}
    </div>
  );
}

const TypeChip = ({ type }: { type?: GraphType }) => (
  <GraphTypeChips types={type ? [type] : []} fallback="named-graph" />
);
