import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Localized } from "@fluent/react";
import type { NamedNode } from "@rdfjs/types";
import { Loading } from "@/helpers/icons.tsx";
import { sh } from "@/helpers/namespaces.ts";
import AutoCompleteOption from "@/outputs/render/components/AutoCompleteOption/index.tsx";
import { useAutoFocusRef } from "@/outputs/render/hooks/useAutoFocusRef.ts";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import { useInterfaceLanguage } from "@/outputs/render/hooks/useInterfaceLanguage.tsx";
import { useOptionLookups } from "@/outputs/render/hooks/useOptionLookups.tsx";
import { useSelectOptions, type ResolvedOption } from "@/outputs/render/hooks/useSelectOptions.tsx";
import { dedupeTerms } from "@/helpers/dedupeTerms.ts";
import { suggestedSingleValues } from "@/helpers/suggestedValues.ts";
import { ontologyDescription, ontologyLabel, valueNodeShapes } from "@/resolution/label.ts";
import { shaclInstancesOfClass } from "@/resolution/targets.ts";
import { selectQueryFor } from "@/structure/selectQuery.ts";
import type { WidgetProps } from "@/widgets/types.ts";
import { useDropdownEscapeModal } from "@/outputs/render/hooks/useDropdownEscapeModal.ts";
import "@/theme/comboBox.css";
import "./style.css";

export default function EnumSelectEditor({
  shape,
  term,
  setTerm,
  labelledBy,
  autoFocus,
}: WidgetProps) {
  const { enableEditInPlace } = useEnvironment();
  const { activeInterfaceLanguage } = useInterfaceLanguage();
  const inOptions = useMemo(() => shape.get(sh("in")), [shape]);
  const selectQuery = useMemo(() => selectQueryFor(shape), [shape]);
  const shClasses = useMemo(() => shape.get(sh("class")), [shape]);
  // No sh:in (or sh:select-driven one) to enumerate, but a sh:class - fall back to every existing
  // local instance of that class. This is the closed/already-known-set case (e.g. a small
  // controlled vocabulary like a unit-of-measure list) that doesn't need AutoCompleteEditor's
  // federated search or InstancesSelectEditor's create-new affordance.
  const classOptions = useMemo(
    () =>
      inOptions.length > 0 || selectQuery
        ? []
        : dedupeTerms(
            shClasses.flatMap((shClass) =>
              shaclInstancesOfClass(shClass, shape.dataGraph, shape.shapesGraph),
            ),
          ),
    [inOptions, selectQuery, shClasses, shape],
  );
  // st:suggestedValues (without its bundles, a drop-down picks one value) - offered only when there's no sh:in (plain or sh:select) to enumerate,
  // listed ahead of (and deduped against) any sh:class instances from classOptions above.
  const suggestedValues = useMemo(
    () => (inOptions.length > 0 || selectQuery ? [] : suggestedSingleValues(shape)),
    [inOptions, selectQuery, shape],
  );
  const options = useMemo(
    () => (inOptions.length > 0 ? inOptions : dedupeTerms([...suggestedValues, ...classOptions])),
    [inOptions, suggestedValues, classOptions],
  );
  // The shape describing the currently selected value (its own sh:node, or - failing that - any
  // node shape targeting its sh:class via sh:targetClass, see valueNodeShapes) - when present (and
  // enableEditInPlace hasn't turned the feature off), the value can be opened and edited in place
  // (see AutoCompleteOption's resourceEditor prop). Not used for the dropdown options themselves,
  // only the closed trigger's current value.
  const nodeShapes = useMemo(() => valueNodeShapes(shape), [shape]);
  const [open, setOpen] = useState(false);
  const [hasOpened, setHasOpened] = useState(false);

  // A sh:select-driven sh:in resolves its own labels as part of its query (useSelectOptions) - the
  // plain rdf:List form instead resolves every NamedNode option's LabelRole label/DepictionRole
  // image up front, in one batched query (useOptionLookups) rather than one per option. A Literal
  // option is already its own label (see valueNodeLabel), so only NamedNode options need a lookup.
  // Both stay deferred until the dropdown is actually opened, so a form with several enum selects
  // (some federated) doesn't fan every one of their queries out on page load - only the closed
  // trigger's own current value (below) needs to resolve eagerly.
  const namedNodeOptions = useMemo(
    () =>
      selectQuery || !hasOpened
        ? []
        : options.filter((option): option is NamedNode => option.termType === "NamedNode"),
    [options, selectQuery, hasOpened],
  );
  const lookups = useOptionLookups(shape, namedNodeOptions);
  const {
    options: selectResolved,
    isLoading: selectLoading,
    error: selectError,
  } = useSelectOptions(shape, hasOpened ? selectQuery : undefined);

  // The batched lookups above only cover the current value once the list has been opened and has
  // resolved (or, for sh:select, if its query happens to return it at all) - until then, resolve it
  // separately, the same way AutoCompleteEditor re-hydrates its currently applied value on mount.
  const hasResolvedCurrentValue = selectQuery
    ? (selectResolved?.some((option) => option.term.value === term.value) ?? false)
    : lookups.some((lookup) => lookup.iri.value === term.value);
  const currentValueIris = useMemo(
    () =>
      term.termType === "NamedNode" && term.value !== "" && !hasResolvedCurrentValue ? [term] : [],
    [term, hasResolvedCurrentValue],
  );
  const currentValueLookups = useOptionLookups(shape, currentValueIris);

  const resolved: ResolvedOption[] = (
    selectQuery
      ? (selectResolved ?? [])
      : options.map((option) => {
          if (option.termType !== "NamedNode") return { term: option };
          const match =
            lookups.find((lookup) => lookup.iri.value === option.value) ??
            currentValueLookups.find((lookup) => lookup.iri.value === option.value);
          // The batched lookup only queries the dataGraph - an option labelled solely in the
          // shapes graph or scoresGraph (e.g. a widget IRI's own rdfs:label from its score.ttl)
          // falls back to ontologyLabel, which checks all three.
          return {
            term: option,
            label:
              match?.label ??
              ontologyLabel({
                term: option,
                propertyShape: shape,
                languages: [activeInterfaceLanguage],
              }),
            classifications: match?.classifications,
            depiction: match?.depiction,
            icon: match?.icon,
            // Likewise: a shui:DescriptionRole value, else the option's own rdfs:comment.
            description:
              match?.description ??
              ontologyDescription({
                term: option,
                propertyShape: shape,
                languages: [activeInterfaceLanguage],
              }),
          };
        })
  ).sort((a, b) => {
    if (a.label && b.label) {
      return a.label.localeCompare(b.label);
    }

    return a.term.value.localeCompare(b.term.value);
  });

  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<(HTMLDivElement | null)[]>([]);
  const triggerRef = useAutoFocusRef<HTMLButtonElement>(autoFocus);
  const listboxId = useId();
  const dropdownRef = useDropdownEscapeModal<HTMLDivElement>();

  useEffect(() => {
    if (open && activeIndex >= 0)
      optionRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex]);

  const current =
    resolved.find((option) => option.term.value === term.value) ??
    (currentValueLookups[0]
      ? {
          term,
          label: currentValueLookups[0].label,
          classifications: currentValueLookups[0].classifications,
          depiction: currentValueLookups[0].depiction,
          icon: currentValueLookups[0].icon,
        }
      : undefined);

  const openList = () => {
    setHasOpened(true);
    setActiveIndex(
      Math.max(
        resolved.findIndex((option) => option.term.value === term.value),
        0,
      ),
    );
    setOpen(true);
  };

  const apply = (option: ResolvedOption) => {
    setTerm(option.term);
    setOpen(false);
  };

  return (
    <div
      ref={containerRef}
      className="st-enum-select"
      onBlur={(event) => {
        if (!containerRef.current?.contains(event.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className="st-enum-select__trigger st-combo-surface"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        // eslint-disable-next-line jsx-a11y/role-supports-aria-props -- focus stays on the trigger while arrow keys move the highlighted option
        aria-activedescendant={
          open && activeIndex >= 0 ? `${listboxId}-option-${activeIndex}` : undefined
        }
        aria-labelledby={labelledBy}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setOpen(false);
          } else if (event.key === "ArrowDown") {
            event.preventDefault();
            if (!open) openList();
            else if (resolved.length > 0) setActiveIndex((index) => (index + 1) % resolved.length);
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            if (!open) openList();
            else if (resolved.length > 0)
              setActiveIndex((index) => (index - 1 + resolved.length) % resolved.length);
          } else if (event.key === "Home" && open && resolved.length > 0) {
            event.preventDefault();
            setActiveIndex(0);
          } else if (event.key === "End" && open && resolved.length > 0) {
            event.preventDefault();
            setActiveIndex(resolved.length - 1);
          } else if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            if (!open) openList();
            else {
              const target = resolved[activeIndex] ?? current;
              if (target) apply(target);
            }
          }
        }}
      >
        {term.value === "" ? (
          <span className="st-enum-select__placeholder">
            <Localized id="select-an-option">- Select an option -</Localized>
          </span>
        ) : (
          <AutoCompleteOption
            term={term}
            label={current?.label}
            classifications={current?.classifications}
            depiction={current?.depiction}
            icon={current?.icon}
            resourceEditor={
              enableEditInPlace
                ? {
                    shapesGraph: shape.shapesGraph,
                    dataGraph: shape.dataGraph,
                    scoresGraph: shape.scoresGraph,
                    widgetRegistry: shape.widgetRegistry,
                    nodeShapes,
                  }
                : undefined
            }
          />
        )}
        <span className="st-enum-select__arrow" aria-hidden="true" />
      </button>

      {open && (
        <div
          ref={dropdownRef}
          id={listboxId}
          className="st-enum-select__results st-combo-results"
          // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- custom-styled ARIA listbox; a native <select> can't render rich options
          role="listbox"
        >
          {selectError ? (
            <div className="st-enum-select__empty st-combo-empty" role="alert">
              <Localized id="autocomplete-search-error">Search failed</Localized>
            </div>
          ) : selectLoading ? (
            <div className="st-enum-select__empty st-combo-empty">
              <Loading />
              <Localized id="loading">Loading</Localized>
            </div>
          ) : null}
          {resolved.map((option, index) => (
            // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/interactive-supports-focus -- ARIA option: keyboard is handled on the trigger via aria-activedescendant
            <div
              key={option.term.value}
              id={`${listboxId}-option-${index}`}
              ref={(el) => {
                optionRefs.current[index] = el;
              }}
              className={`st-enum-select__result st-combo-result ${index === activeIndex ? "st-enum-select__result--active st-combo-result--active" : ""}`}
              // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- native <option> only works inside <select>
              role="option"
              aria-selected={option.term.value === term.value}
              // Keeps focus on the trigger during the click so onBlur above never fires for it -
              // onClick still runs normally afterwards.
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => apply(option)}
            >
              <AutoCompleteOption
                term={option.term}
                label={option.label}
                classifications={option.classifications}
                depiction={option.depiction}
                icon={option.icon}
                description={option.description}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
