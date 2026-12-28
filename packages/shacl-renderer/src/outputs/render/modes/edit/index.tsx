import { clsx } from "clsx";
import type { ModeProps } from "@/outputs/render/render.tsx";
import { useCallback, useContext, useMemo, useRef, useState, type FormEvent } from "react";
import { Localized } from "@fluent/react";
import type { NamedNode, Quad } from "@rdfjs/types";
import { dedupeTerms } from "@/helpers/dedupeTerms.ts";
import { diffQuads } from "@/helpers/diffQuads.ts";
import { snapshotStore } from "@/helpers/snapshotStore.ts";
import { rebuildRdfList } from "@/helpers/rdfList.ts";
import { transact, untracked } from "@/helpers/reactiveRdfStore.ts";
import { renameInQuads } from "@/helpers/renameTerm.ts";
import { termKey } from "@/helpers/termKey.ts";
import { rdf } from "@/helpers/namespaces.ts";
import NodeUIComponent from "@/outputs/render/modes/edit/NodeUIComponent.tsx";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import { orphanedTargetWhereObjects, shapesWhereTargetingFocusNode } from "@/resolution/targets.ts";
import { deactivatedShapesForFocusNode } from "@/resolution/deactivation.ts";
import { useInterfaceLanguage } from "@/outputs/render/hooks/useInterfaceLanguage.tsx";
import { contentLanguageContext } from "@/outputs/render/contexts/contentLanguageContext.tsx";
import { removePropertyPath } from "@/structure/paths/removePropertyPath.ts";
import { seedDefaultValues } from "@/structure/defaultValues.ts";
import { seedTargetClassTypes } from "@/structure/targetClassTypes.ts";
import { NodeUIElement } from "@/structure/NodeUIElement.ts";
import { NO_WIDGETS } from "@/widgets/lookup.ts";
import ContentLanguageSwitcher from "@/outputs/render/components/ContentLanguageSwitcher/index.tsx";
import InterfaceLanguageSwitcher from "@/outputs/render/components/InterfaceLanguageSwitcher/index.tsx";
import Title from "@/outputs/render/components/Title/index.tsx";
import FocusNodeEditor from "@/outputs/render/components/FocusNodeEditor/index.tsx";
import ErrorNavigator from "@/outputs/render/components/ErrorNavigator/index.tsx";
import {
  openCollapsedAround,
  revealHiddenErrors,
} from "@/outputs/render/components/ErrorNavigator/errorTargets.ts";
import SaveWithViolationsButton, {
  SAVE_WITH_VIOLATIONS,
} from "@/outputs/render/components/SaveWithViolationsButton/index.tsx";
import ValidationContextProvider from "@/outputs/render/contexts/ValidationContextProvider.tsx";
import NodeValidationMessages from "@/outputs/render/components/ValidationMessages/NodeValidationMessages.tsx";
import type { ValidationResult } from "@/outputs/render/contexts/validationContext.tsx";
import { submitAttemptContext } from "@/outputs/render/contexts/submitAttemptContext.tsx";
import { formActionsContext } from "@/outputs/render/contexts/formActionsContext.tsx";
import { undoRedoScopeContext } from "@/outputs/render/contexts/undoRedoScopeContext.tsx";
import { useDirtyChange } from "@/outputs/render/hooks/useDirtyChange.ts";
import { useUndoRedoKeys } from "@/outputs/render/hooks/useUndoRedoKeys.ts";
import { withoutImported } from "@/helpers/withoutImported.ts";
import { worstSeverity } from "@/helpers/worstSeverity.ts";
import { isDirtyComparedTo } from "@/validation/dirtyConstraint.ts";

type Props = ModeProps & {
  children?: React.ReactNode;
};

const quadKey = (quad: Quad) =>
  [quad.subject, quad.predicate, quad.object, quad.graph].map(termKey).join(" ");

export default function EditModeWrapper({ children, className }: Props) {
  const formActions = useContext(formActionsContext);
  const {
    focusNode,
    shapesGraph,
    dataGraph,
    scoresGraph,
    widgets,
    importedDataGraph,
    nodeShapes,
    readOnlyGraph,
    onSubmit,
    onDirtyChange,
    enableUndoRedo,
    enableTitle,
    enableFocusNodeEditor,
    enableSaveWithViolations,
  } = useEnvironment();
  // For the st:prefersLanguageIn/st:editsLanguageIn calls in sh:deactivated expressions, which
  // handleSubmit re-evaluates (see useDeactivatedShapes).
  const { activeInterfaceLanguage } = useInterfaceLanguage();
  const contentLanguage = useContext(contentLanguageContext)?.activeLanguage;
  // What Environment.enableFocusNodeEditor's field has renamed the focus node to - applied to the
  // submitted quads only (see handleSubmit), so the live form keeps reading and writing the focus
  // node it was opened for. Only a NamedNode focus node can be renamed (a blank node has no
  // identifier to edit), so for a blank node this always stays the focus node itself.
  const [renamedFocusNode, setRenamedFocusNode] = useState<NamedNode>();
  // dataGraph's identity is stable for the life of this edit session (EnvironmentContextProvider
  // builds the Environment once and never rebuilds it), so this lazy initializer only ever runs on
  // this component's very first render - before any widget has had a chance to mutate dataGraph.
  // Held as a snapshotStore sharing dataGraph's term dictionary, so the copy costs id tuples only.
  const [originalStore] = useState(() => snapshotStore(dataGraph));
  // st:dirty (see validation/dirtyConstraint.ts) compares against this same snapshot, so "dirty"
  // means exactly "submitting now would report a non-empty additions/deletions diff" - including
  // any sh:defaultValue seeded into a new resource below.
  const [isDirty] = useState(() => isDirtyComparedTo(originalStore));
  // The title's Create/Edit pick, fixed at mount (unlike the submit button's live hasTriples) so
  // "Create Person" doesn't turn into "Edit A" as soon as the user starts typing a name.
  // A focus node whose only triples are its rdf:type still counts as new: an embedder creating,
  // say, "a new node shape" hands it over typed already.
  const [startingTypeQuadKeys] = useState(
    () =>
      new Set(
        dataGraph
          .getQuads(focusNode, null, null)
          .filter((quad) => quad.predicate.equals(rdf("type")))
          .map(quadKey),
      ),
  );
  const [isNew] = useState(
    () => dataGraph.getQuads(focusNode, null, null).length === startingTypeQuadKeys.size,
  );
  // A brand-new resource starts out with the rdf:type of its shapes' class target and their
  // sh:defaultValue values (see structure/targetClassTypes.ts and defaultValues.ts) - written after the mount-time snapshot above, so they're part of
  // what onSubmit reports as additions, but untracked, so Ctrl+Z can't undo past where the form
  // started. Runs before any widget mounts, so nothing has subscribed yet to re-render mid-render.
  const [seededQuadKeys] = useState(() => {
    if (!isNew) return new Set<string>();
    const node = new NodeUIElement({
      shapesGraph,
      dataGraph,
      scoresGraph,
      widgetRegistry: widgets ?? NO_WIDGETS,
      focusNode,
      nodeShapes,
    });
    // The class its shape targets (see structure/targetClassTypes.ts) too: without its rdf:type a
    // new resource isn't found through that shape's sh:targetClass once it is saved.
    return new Set(
      untracked(dataGraph, () => [...seedTargetClassTypes(node), ...seedDefaultValues(node)]).map(
        quadKey,
      ),
    );
  });

  // The data as the form opened, seeded defaults included: what Environment.onDirtyChange compares
  // against, so a new resource the user hasn't touched yet isn't a change to ask about.
  const [openedStore] = useState(() => snapshotStore(dataGraph));
  useDirtyChange(dataGraph, openedStore, onDirtyChange);

  // Whether the focus node held anything beyond its own seeded defaults (and, when it started out
  // new, the type it came with) when the form opened - read once from the initial data graph, not
  // the live one: the Create/Update pick describes what was opened, so a new resource must not flip
  // to "Update" as soon as the user starts typing (the title's own pick is fixed at mount the same
  // way, see isNew above).
  const [hasTriples] = useState(() =>
    dataGraph
      .getQuads(focusNode, null, null)
      .some(
        (quad) =>
          !seededQuadKeys.has(quadKey(quad)) && !(isNew && startingTypeQuadKeys.has(quadKey(quad))),
      ),
  );

  // Whether the <form> below has been submitted at least once - usePropertyValidationResults
  // withholds validation results until this is true, so e.g. an untouched sh:minCount-violating
  // field doesn't show as an error before the user has tried to submit, matching how most form
  // libraries gate validation display. Data that already exists is shown validated straight away
  // though: its violations aren't the user's unfinished input, and are worth seeing before editing.
  // Held as plain local state (not read via useContext here)
  // and provided through its own narrow context rather than folded into ValidationContextProvider,
  // so a background revalidation run doesn't force *this* component to re-render: EditModeWrapper
  // sits above NodeUIComponent, and PropertyUIElement instances are rebuilt fresh on every render
  // (see structure/childrenForShape.ts) - re-rendering from up here would hand useWidget's Suspense
  // queries fresh cache keys for every property, remounting widgets mid-edit and stealing focus.
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(!isNew);
  const markSubmitAttempted = useCallback(() => setHasAttemptedSubmit(true), []);
  const submitAttempt = useMemo(
    () => ({ hasAttemptedSubmit, markSubmitAttempted }),
    [hasAttemptedSubmit, markSubmitAttempted],
  );

  // Latest live-validation results (see ValidationContextProvider), written on every revalidation
  // without ever causing *this* component to re-render - handleSubmit reads it imperatively at
  // submit time instead, same reasoning as hasAttemptedSubmit living in its own context: this
  // component sits above NodeUIComponent, and re-rendering from up here on every keystroke would
  // remount widgets mid-edit (see submitAttemptContext's own comment).
  const latestValidationResultsRef = useRef<ValidationResult[]>([]);
  // Validates the data as it is at submit time - see ValidationContextProvider's validateNowRef.
  const validateNowRef = useRef<(() => Promise<ValidationResult[]>) | undefined>(undefined);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const saveWithViolations =
      enableSaveWithViolations && submitter?.getAttribute("name") === SAVE_WITH_VIOLATIONS;
    // A value typed just now is only written when its field loses focus (see useDeferredInput),
    // and Enter submits without that happening. So the field is left and entered again: its value
    // is written before the data is validated and submitted, and the focus stays where it was.
    const active = document.activeElement;
    if (active instanceof HTMLElement && form.contains(active)) {
      active.blur();
      active.focus({ preventScroll: true });
    }
    // Unlocks display of validation results already computed by ValidationContextProvider's live
    // validation, so an sh:minCount-violating field now shows its error.
    markSubmitAttempted();
    // sh:Warning/sh:Info don't affect SHACL conformance - only an sh:Violation blocks submission,
    // same rule shacl-engine itself uses for report.conforms. Validated afresh: the live results
    // may still be those of before the last edit (a value typed just now, then Enter).
    const results = (await validateNowRef.current?.()) ?? latestValidationResultsRef.current;
    // Environment.enableSaveWithViolations' own button submits anyway.
    const conforms = worstSeverity(results) !== "Violation";
    if (!conforms && !saveWithViolations) {
      void revealHiddenErrors(form);
      return;
    }

    // A sh:targetWhere fragment (see NodeUIComponent's own effectiveNodeShapes) that no longer
    // matches has already stopped rendering its fields - but nothing else prunes the triples those
    // fields used to hold, so they'd otherwise resubmit unchanged. Delete them now, for real,
    // before taking the diff snapshot below, so diffQuads picks the deletion up for free.
    // Likewise a shape whose sh:deactivated node expression now holds (see useDeactivatedShapes).
    const activeFragments = await shapesWhereTargetingFocusNode(focusNode, shapesGraph, dataGraph);
    const deactivatedShapes = await deactivatedShapesForFocusNode(
      focusNode,
      shapesGraph,
      dataGraph,
      { interfaceLanguage: activeInterfaceLanguage, contentLanguage },
    );
    const effectiveNodeShapes = dedupeTerms([...nodeShapes, ...activeFragments]);
    const orphaned = await orphanedTargetWhereObjects(
      focusNode,
      shapesGraph,
      dataGraph,
      effectiveNodeShapes,
      readOnlyGraph,
      deactivatedShapes,
    );
    transact(dataGraph, () => {
      for (const entry of orphaned) {
        if (entry.kind === "memberShapeList") {
          // Retires the whole rdf:first/rdf:rest cell chain, not just the link to its head - see
          // orphanedTargetWhereObjects's own doc comment for why a memberShape property needs this
          // instead of a plain removePropertyPath.
          rebuildRdfList(entry.head, [], dataGraph);
          removePropertyPath(entry.path, focusNode, dataGraph, entry.head);
        } else {
          removePropertyPath(entry.path, focusNode, dataGraph, entry.value);
        }
      }
    });

    const originalQuads = originalStore.getQuads();
    const finalQuads =
      !renamedFocusNode || renamedFocusNode.equals(focusNode)
        ? dataGraph.getQuads()
        : renameInQuads(dataGraph.getQuads(), focusNode, renamedFocusNode);
    const { additions, deletions } = diffQuads(originalQuads, finalQuads);

    const store = withoutImported(finalQuads, importedDataGraph);

    onSubmit?.({
      dataGraph: store,
      additions,
      deletions,
      focusNode: renamedFocusNode ?? focusNode,
      conforms,
    });
  };

  const { undoRedoScope, claimUndo } = useUndoRedoKeys(dataGraph, enableUndoRedo ?? true);

  return (
    <undoRedoScopeContext.Provider value={undoRedoScope}>
      <submitAttemptContext.Provider value={submitAttempt}>
        <ValidationContextProvider
          latestResultsRef={latestValidationResultsRef}
          validateNowRef={validateNowRef}
          isDirty={isDirty}
        >
          <form
            onSubmit={handleSubmit}
            // The browser's own check (pattern, min, ...) comes before handleSubmit, and can't point
            // at a field in a collapsed group: it would refuse the submit without a word.
            onInvalidCapture={(event) => openCollapsedAround(event.target as Element)}
            onFocusCapture={claimUndo}
            onPointerDownCapture={claimUndo}
            className={clsx("st-edit-mode", className)}
          >
            <header className="st-header">
              <InterfaceLanguageSwitcher />
              <ContentLanguageSwitcher />
            </header>
            {enableTitle && (
              <Title
                action={isNew ? "create" : "edit"}
                nodeShapes={nodeShapes}
                focusNode={focusNode}
              />
            )}
            {enableFocusNodeEditor && focusNode.termType === "NamedNode" && (
              <FocusNodeEditor
                current={focusNode}
                value={renamedFocusNode ?? focusNode}
                onChange={setRenamedFocusNode}
                dataGraph={dataGraph}
                shapesGraph={shapesGraph}
                nodeShapes={nodeShapes}
              />
            )}

            <NodeValidationMessages />

            <NodeUIComponent noWrapper />
            {children}
            <div className="st-edit-mode--actions">
              {formActions}
              <ErrorNavigator />
              <button className="st-button st-button--primary" type="submit">
                {hasTriples ? (
                  <Localized id="node-ui-submit-update">Update</Localized>
                ) : (
                  <Localized id="node-ui-submit-create">Create</Localized>
                )}
              </button>
              {enableSaveWithViolations && <SaveWithViolationsButton />}
            </div>
          </form>
        </ValidationContextProvider>
      </submitAttemptContext.Provider>
    </undoRedoScopeContext.Provider>
  );
}
