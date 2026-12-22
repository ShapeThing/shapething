import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { Localized } from "@fluent/react";
import type { NamedNode, Term } from "@rdfjs/types";
import { dedupeTerms } from "@/helpers/dedupeTerms.ts";
import { Loading } from "@/helpers/icons.tsx";
import { sh } from "@/helpers/namespaces.ts";
import { termKey } from "@/helpers/termKey.ts";
import AutoCompleteOption from "@/outputs/render/components/AutoCompleteOption/index.tsx";
import ValueChip from "@/outputs/render/components/ValueChip/index.tsx";
import { useContentLanguage } from "@/outputs/render/hooks/useContentLanguage.tsx";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import { useOptionLookups } from "@/outputs/render/hooks/useOptionLookups.tsx";
import { useFacetValueCounts, useFacetValues } from "@/outputs/render/modes/facet/facetData.tsx";
import { valueNodeColor, valueNodeLabel } from "@/resolution/label.ts";
import type { FacetWidgetProps } from "@/widgets/types.ts";
import "./style.css";

/**
 * CategoryFacet for many values: the same options (sh:in on the shape, otherwise the values found
 * in the data, see useFacetValues), the same sh:in it writes and the same counts, but searched for
 * by label in a dropdown instead of listed as checkboxes. The picked values show as removable
 * chips above the search box; picking one keeps the dropdown open, so several are picked in a row.
 * No score of its own: a property shape opts in with st:facet st:AutoCompleteFacet.
 */
export default function AutoCompleteFacet({
  shape,
  getConstraint,
  setConstraint,
  labelledBy,
  reportOptionCount,
  constraint = sh("in"),
}: FacetWidgetProps & {
  // What the picked values are written as: sh:not for st:BlacklistFacet, which excludes them.
  constraint?: NamedNode;
}) {
  const { activeLanguage } = useContentLanguage();
  const { dataEndpoint } = useEnvironment();
  const { values, isLoading } = useFacetValues();
  const valueCounts = useFacetValueCounts();
  const declared = shape.get(sh("in"));
  const options = useMemo(
    () => dedupeTerms(declared.length > 0 ? declared : values),
    [declared, values],
  );

  // How many options this facet offers, for Environment.enableFacetSingleOptionHiding - reported
  // once they have loaded (a declared sh:in needs no wait).
  const optionsReady = declared.length > 0 || !isLoading;
  useEffect(() => {
    if (optionsReady) reportOptionCount?.(options.length);
  }, [reportOptionCount, optionsReady, options.length]);

  // Against an endpoint an option's label lives there (see CategoryFacet).
  const endpointLookups = useOptionLookups(
    shape,
    useMemo(
      () =>
        dataEndpoint
          ? options.filter((option): option is NamedNode => option.termType === "NamedNode")
          : [],
      [dataEndpoint, options],
    ),
    dataEndpoint,
  );
  const labelOf = (option: Term) =>
    endpointLookups.find((result) => result.iri.equals(option))?.label ??
    valueNodeLabel({ term: option, propertyShape: shape, languages: [activeLanguage] }).value;

  const selected = getConstraint(constraint);
  const selectedKeys = new Set(selected.map(termKey));
  const setSelected = (next: Term[]) =>
    setConstraint(constraint, next.length > 0 ? next : undefined);

  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  const needle = search.trim().toLocaleLowerCase();
  const matches = options
    .filter((option) => !selectedKeys.has(termKey(option)))
    .map((option) => ({ option, label: labelOf(option) }))
    .filter(({ label }) => !needle || label.toLocaleLowerCase().includes(needle));
  if (activeIndex >= matches.length && activeIndex !== -1) setActiveIndex(matches.length - 1);

  const pick = (option: Term) => {
    setSelected([...selected, option]);
    setSearch("");
    setActiveIndex(-1);
  };

  // The dropdown's CSS anchor, one per facet (see style.css).
  const anchorName = `--st-autocomplete-facet-${listboxId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  return (
    <div
      className="st-autocomplete-facet"
      style={{ "--st-autocomplete-facet-anchor": anchorName } as CSSProperties}
    >
      {/* The picked chips and the search input share one bordered box - the same textfield look
          shui:SubClassEditor/st:SubClassFacet's own combobox has - rather than chips above a
          separate input. The dropdown panel anchors to this box (see style.css). */}
      <div className="st-autocomplete-facet__field">
        {selected.map((term) => (
          <ValueChip
            key={termKey(term)}
            term={term}
            label={labelOf(term)}
            colors={[valueNodeColor({ term, propertyShape: shape })].filter(
              (color): color is string => Boolean(color),
            )}
            onRemove={() => setSelected(selected.filter((other) => !other.equals(term)))}
            size="small"
          />
        ))}
        <Localized id="autocomplete-search-placeholder" attrs={{ placeholder: true }}>
          <input
            ref={inputRef}
            type="text"
            className="st-autocomplete-facet__input"
            placeholder="Search…"
            role="combobox"
            aria-expanded={open}
            aria-autocomplete="list"
            aria-controls={listboxId}
            aria-activedescendant={
              activeIndex >= 0 ? `${listboxId}-option-${activeIndex}` : undefined
            }
            aria-labelledby={labelledBy}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setOpen(true);
              setActiveIndex(-1);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onKeyDown={(event) => {
              const count = matches.length;
              if (event.key === "Escape") {
                setOpen(false);
              } else if (event.key === "ArrowDown" && count > 0) {
                event.preventDefault();
                setOpen(true);
                setActiveIndex((current) => (current + 1) % count);
              } else if (event.key === "ArrowUp" && count > 0) {
                event.preventDefault();
                setActiveIndex((current) => (current - 1 + count) % count);
              } else if (event.key === "Enter") {
                const target = matches[activeIndex] ?? (needle ? matches[0] : undefined);
                if (target) {
                  event.preventDefault();
                  pick(target.option);
                }
              } else if (event.key === "Backspace" && search === "" && selected.length > 0) {
                setSelected(selected.slice(0, -1));
              }
            }}
          />
        </Localized>
      </div>
      {open && (
        <div
          id={listboxId}
          className="st-combo-results"
          // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- custom-styled ARIA listbox; a native <select> can't render rich options
          role="listbox"
          aria-multiselectable="true"
        >
          {isLoading && options.length === 0 ? (
            <div className="st-combo-empty">
              <Loading />
              <Localized id="loading">Loading</Localized>
            </div>
          ) : matches.length === 0 ? (
            <div className="st-combo-empty">
              <Localized id="autocomplete-no-results">No results found</Localized>
            </div>
          ) : (
            matches.map(({ option, label }, index) => (
              // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/interactive-supports-focus -- ARIA option: keyboard is handled on the input via aria-activedescendant
              <div
                key={termKey(option)}
                id={`${listboxId}-option-${index}`}
                className={`st-autocomplete-facet__result st-combo-result ${index === activeIndex ? "st-combo-result--active" : ""}`}
                // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- native <option> only works inside <select>
                role="option"
                aria-selected={false}
                // Keeps focus on the input, so the dropdown stays open for the next pick.
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => pick(option)}
              >
                <AutoCompleteOption term={option} label={label} highlight={search} />
                {valueCounts && (
                  <span className="st-autocomplete-facet__count">
                    {valueCounts.get(termKey(option)) ?? 0}
                  </span>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
