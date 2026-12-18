import { Fragment, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { Localized } from "@fluent/react";
import type { NamedNode, Term } from "@rdfjs/types";
import { sh, st } from "@/helpers/namespaces.ts";
import { valueNodeLabel } from "@/resolution/label.ts";
import ClassHierarchyTree from "@/outputs/render/components/ClassHierarchyTree/index.tsx";
import ValueChip from "@/outputs/render/components/ValueChip/index.tsx";
import { useInterfaceLanguage } from "@/outputs/render/hooks/useInterfaceLanguage.tsx";
import { useFacetValueCounts, useFacetValues } from "@/outputs/render/modes/facet/facetData.tsx";
import {
  countClassNodes,
  filterClassTree,
  flattenVisibleClassNodes,
  type ClassNode,
} from "@/structure/classHierarchy.ts";
import {
  buildConceptSchemeForest,
  layoutSchemeSelection,
  rollUpSchemeCounts,
  schemeAncestors,
} from "@/structure/conceptSchemeHierarchy.ts";
import type { FacetWidgetProps } from "@/widgets/types.ts";
import "./style.css";

/**
 * Filters by concept schemes picked from a hierarchy derived from skos:broadMatch/skos:narrowMatch
 * between the schemes' own concepts (structure/conceptSchemeHierarchy.ts) - the schemes are linked
 * across schemes, so a scheme's narrower schemes are the ones its concepts map down to. Writes the
 * picked schemes as st:schemeIn, which matches a value that is one of them *or a narrower scheme*
 * (facets/filterShape.ts's syncSchemeInSparqlConstraint bakes the equivalent sh:sparql for external
 * consumers, facets/compileFilter.ts compiles st:schemeIn into the renderer's own queries).
 *
 * The picked schemes show as a trail (A › B › C) when they form one ancestor -> descendant chain,
 * and comma-separated (A, B, C) when they're an unrelated set of siblings - layoutSchemeSelection
 * decides which, see its own doc comment. The tree opens from the same chips+search combobox
 * shui:SubClassEditor/st:SubClassFacet use, since a taxonomy of any real size doesn't fit a flat
 * always-expanded list; every node is independently selectable, and `sh:maxCount 1` renders as
 * single-select radio buttons that replace the previous pick and close the panel.
 */
export default function ConceptSchemeFacet({
  shape,
  getConstraint,
  setConstraint,
  labelledBy,
  reportOptionCount,
}: FacetWidgetProps) {
  const { activeInterfaceLanguage } = useInterfaceLanguage();
  const { values, isLoading } = useFacetValues();
  const valueCounts = useFacetValueCounts();
  const singleSelect = shape.get(sh("maxCount")) === 1;
  const inputType: "checkbox" | "radio" = singleSelect ? "radio" : "checkbox";
  const selected = getConstraint(st("schemeIn"));
  const groupName = useId();
  // The dropdown panel is positioned against this facet's own chips box (see style.css): a unique
  // anchor name per instance, since several facets can be open at once.
  const anchorName = `--st-concept-scheme-facet-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const chips: Term[] = selected;
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const rowRefs = useRef<Map<string, HTMLLabelElement>>(new Map());

  const optionSchemes = useMemo(
    () => values.filter((value): value is NamedNode => value.termType === "NamedNode"),
    [values],
  );

  const forest = useMemo(
    () => buildConceptSchemeForest(shape, optionSchemes, [activeInterfaceLanguage]),
    [shape, optionSchemes, activeInterfaceLanguage],
  );

  // How many schemes this facet offers, for Environment.enableFacetSingleOptionHiding - reported
  // only once the values have loaded, so a facet isn't hidden on its first, empty render.
  const optionCount = useMemo(() => countClassNodes(forest), [forest]);
  useEffect(() => {
    if (!isLoading) reportOptionCount?.(optionCount);
  }, [reportOptionCount, isLoading, optionCount]);

  const ancestors = useMemo(() => schemeAncestors(forest), [forest]);
  const layout = useMemo(
    () =>
      layoutSchemeSelection(
        chips.filter((chip): chip is NamedNode => chip.termType === "NamedNode"),
        ancestors,
      ),
    [chips, ancestors],
  );

  // valueCounts is an exact-match tally - rolled up here through the same derived hierarchy so a
  // broader scheme's count reflects everything mapped under it too (see rollUpSchemeCounts).
  const rolledUpValueCounts = useMemo(
    () => (valueCounts ? rollUpSchemeCounts(forest, valueCounts) : valueCounts),
    [valueCounts, forest],
  );

  const query = search.trim().toLowerCase();
  const filteredForest = useMemo(
    () =>
      forest
        .map((root) => filterClassTree(root, query))
        .filter((root): root is ClassNode => root !== undefined),
    [forest, query],
  );
  const visibleItems = useMemo(
    () => filteredForest.flatMap((root) => flattenVisibleClassNodes(root, query)),
    [filteredForest, query],
  );
  const activeTerm = visibleItems[activeIndex]?.term.value;

  // A fresh set of matches invalidates whatever the previous search had highlighted (adjusted
  // during render rather than in an effect).
  const [highlightedItems, setHighlightedItems] = useState(visibleItems);
  if (highlightedItems !== visibleItems) {
    setHighlightedItems(visibleItems);
    setActiveIndex(-1);
  }

  // Jumps the (possibly long) tree to whatever's currently highlighted - including a picked
  // scheme the moment the tree opens (see openPanel).
  useEffect(() => {
    if (isOpen && activeTerm) {
      rowRefs.current.get(activeTerm)?.scrollIntoView({ block: "nearest" });
    }
  }, [isOpen, activeTerm]);

  const isChecked = (candidate: NamedNode): boolean =>
    selected.some((term) => term.equals(candidate));

  const openPanel = () => {
    const anchor = selected[0]?.value;
    setActiveIndex(visibleItems.findIndex((item) => item.term.value === anchor));
    setIsOpen(true);
  };

  const removeChip = (chip: Term) => {
    const next = selected.filter((term) => !term.equals(chip));
    setConstraint(st("schemeIn"), next.length > 0 ? next : undefined);
  };

  // Single-select: picking a scheme replaces the whole constraint and closes the panel, same as
  // SubClassFacet's own single-valued case. Multi-select: toggling a box adds/removes right away
  // and leaves the panel open for further picks - refocusing the search input afterwards (same as
  // removeChip below) undoes the browser's own focus move onto the checkbox that was just clicked.
  const toggle = (candidate: NamedNode, checked: boolean) => {
    if (singleSelect) {
      setConstraint(st("schemeIn"), checked ? [candidate] : undefined);
      setSearch("");
      setIsOpen(false);
      return;
    }
    const next = checked
      ? [...selected, candidate]
      : selected.filter((term) => !term.equals(candidate));
    setConstraint(st("schemeIn"), next.length > 0 ? next : undefined);
    searchRef.current?.focus();
  };

  return (
    <div
      ref={containerRef}
      className="st-concept-scheme-facet"
      style={{ "--st-concept-scheme-facet-anchor": anchorName } as CSSProperties}
      onBlur={(event) => {
        if (!containerRef.current?.contains(event.relatedTarget as Node | null)) {
          setSearch("");
          setIsOpen(false);
        }
      }}
    >
      <div className="st-concept-scheme-facet__chips">
        {layout.ordered.map((chip, index) => (
          <Fragment key={chip.value}>
            {index > 0 && (
              <span className="st-concept-scheme-facet__separator" aria-hidden="true">
                {layout.trail ? "›" : ","}
              </span>
            )}
            <ValueChip
              term={chip}
              label={
                valueNodeLabel({
                  term: chip,
                  propertyShape: shape,
                  languages: [activeInterfaceLanguage],
                }).value
              }
              onRemove={() => {
                removeChip(chip);
                searchRef.current?.focus();
              }}
            />
          </Fragment>
        ))}
        <Localized id="autocomplete-search-placeholder" attrs={{ placeholder: true }}>
          <input
            ref={searchRef}
            type="text"
            className="st-concept-scheme-facet__input"
            placeholder="Search…"
            aria-labelledby={labelledBy}
            value={search}
            onFocus={openPanel}
            // A single-select pick closes the panel without ever blurring this input (see
            // ClassHierarchyTree's row - its onMouseDown keeps focus right where it was) - so a
            // second click straight back into an already-focused input fires no further "focus"
            // event and would otherwise leave the panel stuck closed. onClick re-opens it
            // regardless of whether focus actually moved.
            onClick={openPanel}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                if (search) setSearch("");
                else searchRef.current?.blur();
              } else if (event.key === "Backspace" && search === "" && chips.length > 0) {
                removeChip(chips[chips.length - 1]);
              } else if (event.key === "ArrowDown" && visibleItems.length > 0) {
                event.preventDefault();
                setActiveIndex((index) => (index + 1) % visibleItems.length);
              } else if (event.key === "ArrowUp" && visibleItems.length > 0) {
                event.preventDefault();
                setActiveIndex((index) => (index <= 0 ? visibleItems.length - 1 : index - 1));
              } else if (event.key === "Home" && visibleItems.length > 0) {
                event.preventDefault();
                setActiveIndex(0);
              } else if (event.key === "End" && visibleItems.length > 0) {
                event.preventDefault();
                setActiveIndex(visibleItems.length - 1);
              } else if (event.key === "Enter") {
                event.preventDefault();
                const target = visibleItems[activeIndex] ?? visibleItems[0];
                if (target) toggle(target.term, singleSelect ? true : !isChecked(target.term));
              }
            }}
          />
        </Localized>
      </div>

      {isOpen && (
        <div className="st-concept-scheme-facet__panel">
          <ClassHierarchyTree
            roots={filteredForest}
            query={query}
            inputType={inputType}
            groupName={groupName}
            isChecked={isChecked}
            activeTerm={activeTerm}
            rowRefs={rowRefs}
            valueCounts={rolledUpValueCounts}
            onToggle={toggle}
          />
        </div>
      )}
    </div>
  );
}
