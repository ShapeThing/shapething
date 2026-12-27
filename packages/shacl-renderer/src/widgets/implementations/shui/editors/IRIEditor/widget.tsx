import ModalPresence from "@/outputs/render/components/Modal/ModalPresence.tsx";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useAllowedUrls } from "@/helpers/requestGuard.ts";
import { Localized } from "@fluent/react";
import type { NamedNode, Quad_Subject } from "@rdfjs/types";
import { factory } from "@/helpers/factory.ts";
import { Link, Loading } from "@/helpers/icons.tsx";
import { sh, xsd } from "@/helpers/namespaces.ts";
import { knownIris } from "@/helpers/knownIris.ts";
import { bestByLanguage } from "@/helpers/bestByLanguage.ts";
import { localNameLabel } from "@/helpers/localNameLabel.ts";
import type { BCP47 } from "@/types/BCP47.ts";
import { expandPrefixed, prefixedIri } from "@/helpers/prefixedIri.ts";
import { applyBundle, searchGroupsFor, suggestedIriOptions } from "@/helpers/suggestedValues.ts";
import { termKey } from "@/helpers/termKey.ts";
import Modal from "@/outputs/render/components/Modal/index.tsx";
import ResourceEditButton, {
  type ResourceEditor,
} from "@/outputs/render/components/ResourceEditButton/index.tsx";
import { useAutoFocusRef } from "@/outputs/render/hooks/useAutoFocusRef.ts";
import { useContentLanguage } from "@/outputs/render/hooks/useContentLanguage.tsx";
import { useDataGraphObjects } from "@/outputs/render/hooks/useDataGraphObjects.tsx";
import { useSuggestedExpressionValues } from "@/outputs/render/hooks/useDerivedValues.ts";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import { useLovSuggestions, type Suggestion } from "@/outputs/render/hooks/useLovSuggestions.ts";
import { useReactiveRead } from "@/outputs/render/hooks/useReactiveRead.tsx";
import ViewNodeUIElementChildren from "@/outputs/render/modes/view/NodeUIElementChildren.tsx";
import { valueNodeLabel, valueNodeShapes } from "@/resolution/label.ts";
import { shapesTargetingNode } from "@/resolution/targets.ts";
import { useNestedNode } from "@/outputs/render/hooks/useNestedNode.ts";
import type { WidgetProps } from "@/widgets/types.ts";
import { iriTypesFor } from "./iriType.ts";
import { useDropdownEscapeModal } from "@/outputs/render/hooks/useDropdownEscapeModal.ts";
import "@/theme/comboBox.css";
import "./style.css";

// Mirrors shui:hasImageFileExtension (src/scoring/widget-scoring.ttl) - same extension list, kept
// in sync by hand since this only drives a live-preview toggle here, not a SHACL score rule.
const IMAGE_EXTENSION_PATTERN = /\.(jpg|jpeg|png|gif|bmp|svg|webp|avif)$/i;

// The full IRI + a friendlier display name for a suggestion row, regardless of which source it
// came from - for a "suggested"/"local" suggestion its label (`labelOf`, when it has one of its
// own), else its prefixedIri() (falling back to its full IRI when no known prefix matches); the
// already-compact prefixedName lovTermSearch.ts built from the typed prefix for a "lov" one (no
// local prefix lookup needed for it).
// A "lov" one is named the same way when the graphs know it, else by the vocabulary file's own
// label (in the active content language, see bestByLanguage), else by that prefixedName.
function suggestionDisplay(
  suggestion: Exclude<Suggestion, { kind: "bundle" }>,
  sourcePrefixes: Record<string, string>,
  labelOf: (iri: NamedNode) => string | undefined,
  languages: BCP47[],
): { name: string; iri: string } {
  if (suggestion.kind !== "lov") {
    const iri = suggestion.iri.value;
    return {
      name: labelOf(suggestion.iri) ?? prefixedIri(suggestion.iri, sourcePrefixes) ?? iri,
      iri,
    };
  }
  const { term } = suggestion;
  return {
    name: labelOf(term.uri) ?? bestByLanguage(term.labels, languages)?.value ?? term.prefixedName,
    iri: term.uri.value,
  };
}

function suggestionUri(suggestion: Exclude<Suggestion, { kind: "bundle" }>) {
  return suggestion.kind === "lov" ? suggestion.term.uri : suggestion.iri;
}

function suggestionKey(suggestion: Suggestion): string {
  if (suggestion.kind === "bundle") return `bundle:${termKey(suggestion.bundle.node)}`;
  return `${suggestion.kind}:${suggestionUri(suggestion).value}`;
}

// A bundle (see helpers/suggestedValues.ts) is one of the shape author's own suggestions, so it
// shares the "Suggested" group heading with them.
const suggestionGroup = (suggestion: Suggestion) =>
  suggestion.kind === "bundle"
    ? "suggested"
    : suggestion.kind === "search"
      ? `search:${suggestion.group ?? ""}`
      : suggestion.kind;

function IriOption({
  suggestion,
  display,
}: {
  suggestion: Exclude<Suggestion, { kind: "bundle" }>;
  display: { name: string; iri: string };
}) {
  return (
    <>
      <span className="st-iri-editor-option__name">
        {display.name}
        {suggestion.kind === "lov" && (
          <span className="st-iri-editor-option__type">
            {suggestion.term.type === "class" ? (
              <Localized id="iri-editor-suggestion-type-class">class</Localized>
            ) : (
              <Localized id="iri-editor-suggestion-type-property">property</Localized>
            )}
          </span>
        )}
      </span>
      {display.name !== display.iri && (
        <span className="st-iri-editor-option__iri">{display.iri}</span>
      )}
    </>
  );
}

// A bundle row: its label, with how many values picking it adds.
function BundleOption({ label, count }: { label: string | undefined; count: number }) {
  const countText = (
    <Localized id="suggested-bundle-count" vars={{ count }}>
      {`${count} values`}
    </Localized>
  );
  return label ? (
    <>
      <span className="st-iri-editor-option__name">{label}</span>
      <span className="st-iri-editor-option__iri">{countText}</span>
    </>
  ) : (
    <span className="st-iri-editor-option__name">{countText}</span>
  );
}

export default function IRIEditor({ shape, term, setTerm, labelledBy, autoFocus }: WidgetProps) {
  const { sourcePrefixes, enableEditInPlace, enableViewInPlace } = useEnvironment();
  const { activeLanguage } = useContentLanguage();
  const pattern = shape.get(sh("pattern"))?.source;
  const minLength = shape.get(sh("minLength"));
  const maxLength = shape.get(sh("maxLength"));

  const [localValue, setLocalValue] = useState(term.value);
  // Reset once the committed value moves on - a broken image at one IRI shouldn't suppress the
  // preview forever once the user points this property at a different one.
  const [previewFailed, setPreviewFailed] = useState(false);
  // Keep local state in sync if term changes from outside (adjusted during render rather than in
  // an effect, so there's no extra render with stale values).
  const [syncedTermValue, setSyncedTermValue] = useState(term.value);
  if (syncedTermValue !== term.value) {
    setSyncedTermValue(term.value);
    setLocalValue(term.value);
    setPreviewFailed(false);
  }

  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const listboxId = useId();
  const dropdownRef = useDropdownEscapeModal<HTMLDivElement>();

  // `localValue` starts (and, after a blur/reopen, restarts) as the field's already-committed
  // value, not empty - so it alone can't tell "the user typed a search" apart from "this field
  // just opened on its existing value". This tracks the former: reset false on every focus, set
  // true only by the onChange handler below (a real keystroke), so suggestions stay hidden until
  // the user actually edits something, even though the field itself shows text right away.
  const [hasTypedSinceFocus, setHasTypedSinceFocus] = useState(false);

  const trimmedValue = localValue.trim();
  const searchQuery = hasTypedSinceFocus ? trimmedValue : "";
  // st:iriType (see iriType.ts) lets the shape scope suggestions to just classes or just
  // properties; undefined (the default) searches LOV for both.
  const lovTypes = iriTypesFor(shape);
  // st:searchValues: IRIs this field searches in addition to the ones its graphs already hold,
  // each under its own group in the results (see helpers/suggestedValues.ts) - the graphs of the
  // project the form is edited in, say.
  const searchGroups = useMemo(
    () => searchGroupsFor(shape, [activeLanguage]),
    [shape, activeLanguage],
  );
  // Such an IRI is a declared search source, not one in use: it is offered in its own group, so
  // keep it out of the known-IRI candidates ("already in use", see useLovSuggestions).
  const searchValues = useMemo(
    () => new Set(searchGroups.flatMap((group) => group.values.map((value) => value.value))),
    [searchGroups],
  );
  // A full scan of both graphs - only worth doing once a search actually starts (an empty query
  // matches no local candidates, see useLovSuggestions), and then once per search rather than per
  // keystroke: nothing is written to the graphs while typing, the value commits on blur.
  const isSearching = searchQuery !== "";
  const candidates = useMemo(
    () =>
      isSearching
        ? knownIris(shape.dataGraph, shape.shapesGraph).filter(
            (iri) => !searchValues.has(iri.value),
          )
        : [],
    [isSearching, shape.dataGraph, shape.shapesGraph, searchValues],
  );
  // st:suggestedValues (only when there's no sh:in, same as AutoCompleteEditor/EnumSelectEditor):
  // offered first, all of them on a bare focus. Only NamedNodes - this editor only writes IRIs. A
  // bundle (several values at once, see helpers/suggestedValues.ts) is left out once every one of
  // its values is already there.
  const existingObjects = useDataGraphObjects(shape);
  const { values: statedValues, bundles: allBundles } = useMemo(
    () => suggestedIriOptions(shape, [activeLanguage]),
    [shape, activeLanguage],
  );
  // And what its node expressions give for the focus node, after the stated ones.
  const derivedValues = useSuggestedExpressionValues(shape);
  const suggestedValues = useMemo(
    () =>
      derivedValues.length
        ? [
            ...statedValues,
            ...derivedValues.filter((iri) => !statedValues.some((v) => v.equals(iri))),
          ]
        : statedValues,
    [statedValues, derivedValues],
  );
  const bundles = allBundles.filter((bundle) =>
    bundle.values.some((value) => !existingObjects.some((object) => object.equals(value))),
  );
  // A suggestion row's label: the same valueNodeLabel resolution, the data graph first and then the
  // shapes graph - where an offered value nothing uses yet (st:suggestedValues) can only be named.
  // Its local-name fallback doesn't count as a label: the row shows the prefixed IRI instead.
  const suggestionLabel = (iri: NamedNode): string | undefined => {
    const label = valueNodeLabel({ term: iri, propertyShape: shape, languages: [activeLanguage] });
    return label.value === (localNameLabel(iri) ?? iri.value) ? undefined : label.value;
  };

  // Each candidate's label, to match a typed word against too: RDA's classes and properties have
  // opaque IRIs (C10006) and are only findable by label ("expression"). Built once per search,
  // like `candidates`; only the ones with a label of their own (suggestionLabel below).
  const candidateLabels = useMemo(() => {
    const labels = new Map<string, string>();
    const searchSources = searchGroups.flatMap((group) => group.values);
    for (const candidate of [...candidates, ...suggestedValues, ...searchSources]) {
      const label = suggestionLabel(candidate);
      if (label !== undefined) labels.set(candidate.value, label);
    }
    return labels;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- suggestionLabel reads these graphs in activeLanguage
  }, [candidates, suggestedValues, searchGroups, activeLanguage]);
  const { suggestions, isSearchingLov } = useLovSuggestions(candidates, searchQuery, {
    lovTypes,
    enabled: suggestionsOpen,
    suggested: suggestedValues,
    bundles,
    searchGroups,
    labels: candidateLabels,
  });
  const dropdownOpen = suggestionsOpen && (suggestions.length > 0 || isSearchingLov);

  // A property taking its IRIs as xsd:anyURI literals (such as sh:namespace), or a value that
  // already is one, keeps the literal form.
  const asLiteral =
    (term.termType === "Literal" && term.datatype.equals(xsd("anyURI"))) ||
    Boolean(shape.get(sh("datatype"))?.equals(xsd("anyURI")));
  // A typed prefixed name ("ex:Thing") is stored as the full IRI its prefix stands for.
  const commit = (typed: string) => {
    const value = expandPrefixed(typed, sourcePrefixes);
    if (value === term.value) return;
    setTerm(asLiteral ? factory.literal(value, xsd("anyURI")) : factory.namedNode(value));
  };

  const activateSuggestion = (suggestion: Suggestion) => {
    if (suggestion.kind === "bundle") {
      // The field shows the value it now holds, so the blur's commit() writes nothing more.
      setLocalValue(applyBundle(shape, term, setTerm, suggestion.bundle.values).value);
      setSuggestionsOpen(false);
      setIsEditing(false);
      return;
    }
    const value = suggestionUri(suggestion).value;
    setLocalValue(value);
    commit(value);
    setSuggestionsOpen(false);
  };

  const ref = useAutoFocusRef<HTMLInputElement>(autoFocus);

  // A value already present starts collapsed to its resolved label + prefixed IRI (displayName/displayIri below); clicking it opens the
  // input on the full IRI. A freshly added (empty) value has nothing to show, so it opens
  // straight into the input - and committing back down to empty (the value was cleared) falls
  // back to the input too, since there's nothing left to display.
  const [isEditing, setIsEditing] = useState(() => term.value.length === 0);
  const showInput = isEditing || term.value.length === 0;

  const focusOnOpenRef = useRef(false);
  const openForEdit = () => {
    focusOnOpenRef.current = true;
    setIsEditing(true);
  };
  useEffect(() => {
    if (isEditing && focusOnOpenRef.current) {
      focusOnOpenRef.current = false;
      ref.current?.focus();
    }
  }, [isEditing, ref]);

  const looksLikeImage =
    term.value.length > 0 && !previewFailed && IMAGE_EXTENSION_PATTERN.test(term.value);
  // With enableExternalRequestApproval only once its origin is allowed (helpers/requestGuard.ts).
  const previewAllowed = useAllowedUrls(looksLikeImage ? term.value : undefined);
  const showPreview = looksLikeImage && previewAllowed;

  // The collapsed value's text - the same shui:LabelRole/rdfs:label resolution every other value-
  // node label goes through (valueNodeLabel), kept live via useReactiveRead so a later edit to the
  // referenced resource's label triples shows up here too. Content, not chrome: follows content
  // language. The full IRI stays available on hover (title) and in the input once opened.
  const displayName = useReactiveRead(
    shape.dataGraph,
    `iri-editor-label@${term.value}@${activeLanguage}`,
    () => valueNodeLabel({ term, propertyShape: shape, languages: [activeLanguage] }).value,
  );

  // Shown muted after displayName in the collapsed value: the compact prefix:localName form
  // (falling back to the full IRI when no known prefix matches).
  const displayIri =
    (term.value ? prefixedIri(factory.namedNode(term.value), sourcePrefixes) : undefined) ??
    term.value;

  // The shape(s) to render the referenced resource with for Environment.enableEditInPlace/
  // enableViewInPlace - only when it already exists in dataGraph (same gate as
  // AutoCompleteOption's edit icon and LabelViewer's view modal). The property's own declared
  // value shapes (sh:node, or shapes targeting its sh:class - see valueNodeShapes) win; a plain IRI
  // property usually declares neither, so it falls back to whichever shapes target the value
  // itself (shapesTargetingNode, as LabelViewer does).
  const declaredNodeShapes = useMemo(() => valueNodeShapes(shape), [shape]);
  const resourceShapes = useReactiveRead(
    shape.dataGraph,
    `iri-editor-resource-shapes@${term.value}@${enableEditInPlace}@${enableViewInPlace}@${declaredNodeShapes
      .map((nodeShape) => nodeShape.value)
      .join(" ")}`,
    (): Quad_Subject[] => {
      if (!enableEditInPlace && !enableViewInPlace) return [];
      if (term.termType !== "NamedNode" || term.value.length === 0) return [];
      if (shape.dataGraph.getQuads(term, null, null).length === 0) return [];
      if (declaredNodeShapes.length > 0) return declaredNodeShapes;
      return shapesTargetingNode(term, shape.shapesGraph, shape.dataGraph);
    },
  );

  const resourceEditor = useMemo<ResourceEditor>(
    () => ({
      shapesGraph: shape.shapesGraph,
      dataGraph: shape.dataGraph,
      scoresGraph: shape.scoresGraph,
      widgetRegistry: shape.widgetRegistry,
      nodeShapes: resourceShapes,
    }),
    [shape, resourceShapes],
  );

  const canViewInPlace = Boolean(enableViewInPlace) && resourceShapes.length > 0;
  const [viewing, setViewing] = useState(false);
  const viewNodeUiElement = useNestedNode(
    shape,
    viewing && canViewInPlace && term.termType === "NamedNode" ? term : undefined,
    { nodeShapes: resourceShapes },
  );

  return (
    <div className="st-iri-editor">
      <div className="st-iri-editor__row">
        <div className="st-iri-editor__combo">
          {showInput ? (
            <>
              <input
                ref={ref}
                type="text"
                className="st-input"
                role="combobox"
                aria-expanded={dropdownOpen}
                aria-autocomplete="list"
                aria-controls={listboxId}
                aria-activedescendant={
                  dropdownOpen && activeIndex >= 0
                    ? `${listboxId}-option-${activeIndex}`
                    : undefined
                }
                value={localValue}
                onChange={(event) => {
                  setLocalValue(event.target.value);
                  setSuggestionsOpen(true);
                  setHasTypedSinceFocus(true);
                  setActiveIndex(-1);
                }}
                onFocus={() => {
                  setSuggestionsOpen(true);
                  setHasTypedSinceFocus(false);
                }}
                onBlur={(event) => {
                  commit(localValue);
                  setSuggestionsOpen(false);
                  // Focus moving to this value's own fly-out (WidgetSwitcher, LogicalConstraint-
                  // Switcher, AlternativePathSwitcher - see WidgetSlot) isn't the user leaving this
                  // field, just clicking a control that lives outside the <input> itself. Collapsing
                  // back to the display button here would yank the field out from under them mid-
                  // click. Scoped to the fly-out specifically (not the whole widget wrapper), so
                  // tabbing to this same value's own external-link suffix still collapses as usual.
                  const nextFocus = event.relatedTarget as Element | null;
                  if (nextFocus?.closest(".st-property-object__fly-out")) return;
                  setIsEditing(false);
                }}
                onKeyDown={(event) => {
                  if (event.key === "ArrowDown" && suggestions.length > 0) {
                    event.preventDefault();
                    setSuggestionsOpen(true);
                    setActiveIndex((current) => (current + 1) % suggestions.length);
                  } else if (event.key === "ArrowUp" && suggestions.length > 0) {
                    event.preventDefault();
                    setSuggestionsOpen(true);
                    setActiveIndex(
                      (current) => (current - 1 + suggestions.length) % suggestions.length,
                    );
                  } else if (event.key === "Escape") {
                    setSuggestionsOpen(false);
                  } else if (event.key === "Enter" && dropdownOpen && activeIndex >= 0) {
                    // Only fills the field - doesn't submit the enclosing form.
                    event.preventDefault();
                    activateSuggestion(suggestions[activeIndex]);
                  }
                }}
                autoComplete="off"
                pattern={pattern}
                minLength={minLength}
                maxLength={maxLength}
                aria-labelledby={labelledBy}
              />
              {dropdownOpen && (
                // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- custom-styled ARIA listbox; a native <select> can't render rich options
                <div ref={dropdownRef} id={listboxId} className="st-combo-results" role="listbox">
                  {suggestions.map((suggestion, index) => {
                    const isFirstOfGroup =
                      index === 0 ||
                      suggestionGroup(suggestions[index - 1]) !== suggestionGroup(suggestion);
                    return (
                      <div key={suggestionKey(suggestion)}>
                        {isFirstOfGroup && (
                          <div className="st-iri-editor-group-label" role="presentation">
                            {suggestionGroup(suggestion) === "suggested" ? (
                              <Localized id="iri-editor-suggestion-suggested">Suggested</Localized>
                            ) : suggestion.kind === "local" ? (
                              <Localized id="iri-editor-suggestion-in-use">
                                Already in use
                              </Localized>
                            ) : suggestion.kind === "search" ? (
                              // The host's own group name (e.g. "Project graphs"), or a generic one.
                              (suggestion.group ?? (
                                <Localized id="iri-editor-suggestion-search">
                                  Search results
                                </Localized>
                              ))
                            ) : (
                              <Localized id="iri-editor-suggestion-from-lov">Suggestions</Localized>
                            )}
                          </div>
                        )}
                        {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/interactive-supports-focus -- ARIA option: keyboard is handled on the input via aria-activedescendant */}
                        <div
                          id={`${listboxId}-option-${index}`}
                          // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- native <option> only works inside <select>
                          role="option"
                          data-group={suggestion.kind}
                          aria-selected={
                            suggestion.kind !== "bundle" &&
                            suggestionUri(suggestion).value === trimmedValue
                          }
                          className={`st-combo-result st-iri-editor-option${
                            index === activeIndex ? " st-combo-result--active" : ""
                          }`}
                          // Keeps focus on the input during the click so onBlur above never fires.
                          onMouseDown={(event) => event.preventDefault()}
                          onMouseEnter={() => setActiveIndex(index)}
                          onClick={() => activateSuggestion(suggestion)}
                        >
                          {suggestion.kind === "bundle" ? (
                            <BundleOption
                              label={suggestion.bundle.label}
                              count={suggestion.bundle.values.length}
                            />
                          ) : (
                            <IriOption
                              suggestion={suggestion}
                              display={suggestionDisplay(
                                suggestion,
                                sourcePrefixes,
                                suggestionLabel,
                                [activeLanguage],
                              )}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {isSearchingLov && (
                    <div className="st-combo-empty" role="presentation">
                      <Loading />
                      <Localized id="loading">Loading</Localized>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <button
              type="button"
              className="st-input st-iri-editor__display"
              aria-labelledby={labelledBy}
              title={term.value}
              onClick={openForEdit}
            >
              <span className="st-iri-editor__display-label">{displayName}</span>
              {displayIri !== displayName && (
                <span className="st-iri-editor__display-iri">{displayIri}</span>
              )}
            </button>
          )}
        </div>
        <ResourceEditButton
          term={term}
          label={displayName}
          resourceEditor={resourceEditor}
          className="st-input-suffix st-iri-editor__edit"
        />
        {term.value ? (
          <a
            className="st-input-suffix has-value"
            href={term.value}
            target={canViewInPlace ? undefined : "_blank"}
            rel="noopener noreferrer"
            aria-haspopup={canViewInPlace ? "dialog" : undefined}
            onClick={
              canViewInPlace
                ? (event) => {
                    // Same as LabelViewer: a modifier or middle click still follows href as a
                    // normal link - only a plain left click opens the read-only modal.
                    if (
                      event.button !== 0 ||
                      event.metaKey ||
                      event.ctrlKey ||
                      event.shiftKey ||
                      event.altKey
                    ) {
                      return;
                    }
                    event.preventDefault();
                    setViewing(true);
                  }
                : undefined
            }
          >
            <Link />
          </a>
        ) : (
          <span className="st-input-suffix">
            <Link />
          </span>
        )}
      </div>
      {canViewInPlace && (
        <ModalPresence>
          {viewing && (
            <Modal open onClose={() => setViewing(false)} title={displayName}>
              {viewNodeUiElement && <ViewNodeUIElementChildren nodeUiElement={viewNodeUiElement} />}
            </Modal>
          )}
        </ModalPresence>
      )}
      {showPreview && (
        <div className="st-iri-editor__preview">
          <img
            className="st-iri-editor__preview-image"
            src={term.value}
            alt=""
            onError={() => setPreviewFailed(true)}
          />
        </div>
      )}
    </div>
  );
}
