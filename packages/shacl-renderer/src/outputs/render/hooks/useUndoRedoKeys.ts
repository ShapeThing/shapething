import { useEffect, useMemo, useRef, useState } from "react";
import type { RdfStore } from "rdf-stores";
import { getHistory } from "@/helpers/reactiveRdfStore.ts";
import type { UndoRedoScope } from "@/outputs/render/contexts/undoRedoScopeContext.tsx";

// True for an element the browser already gives its own text-undo (a text input/textarea, or a
// contentEditable like RichTextEditor) - Ctrl+Z/Ctrl+Y there is left alone (see the keydown
// listener below) rather than fighting that native undo for an in-progress, not-yet-committed edit.
function isEditableTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
  );
}

// Which edit form Ctrl+Z/Ctrl+Y belongs to when several are on one page (web components, a
// nested renderer): the one the user last focused or clicked in. Focus alone isn't
// enough - a widget swap can drop focus to <body> (see the keydown listener below) - so the claim
// sticks until another form takes it. The first form to mount holds it until then.
let undoOwner: symbol | undefined;

/**
 * Ctrl+Z and Ctrl+Y for a form that writes to `dataGraph`: `undoRedoScope` goes in its
 * undoRedoScopeContext, `claimUndo` on its onFocusCapture and onPointerDownCapture.
 */
export function useUndoRedoKeys(dataGraph: RdfStore, enabled: boolean) {
  // A Modal editing its own staging graph (see Modal's `dataGraph` prop) pushes its scope here
  // while open, so Ctrl+Z/Ctrl+Y below acts on the innermost open one instead of always on this
  // form's own live dataGraph - see undoRedoScopeContext's own doc comment for why this needs to
  // be an explicit stack rather than relying on DOM/React event bubbling (a widget swap can move
  // focus outside this <form> entirely, e.g. to <body>, where a bubble-based handler scoped to the
  // form would never see the keypress at all).
  const undoRedoStackRef = useRef<UndoRedoScope[]>([]);
  const undoRedoScope = useMemo(
    () => ({
      push: (scope: UndoRedoScope) => {
        undoRedoStackRef.current.push(scope);
        return () => {
          const index = undoRedoStackRef.current.indexOf(scope);
          if (index !== -1) undoRedoStackRef.current.splice(index, 1);
        };
      },
    }),
    [],
  );

  const [undoToken] = useState(() => Symbol("edit-form"));
  useEffect(() => {
    undoOwner ??= undoToken;
    return () => {
      if (undoOwner === undoToken) undoOwner = undefined;
    };
  }, [undoToken]);
  // React focus/pointer events bubble through portals, so a Modal opened from a widget in this
  // form (portaled to <body>) still claims undo for this form - and a nested form's own claim,
  // made after its ancestors' in the capture order, wins.
  const claimUndo = () => {
    undoOwner = undoToken;
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (undoOwner !== undoToken) return;
      const scope = undoRedoStackRef.current.at(-1) ?? {
        dataGraph,
        enabled,
      };
      if (!scope.enabled) return;
      const history = getHistory(scope.dataGraph);
      if (!history) return;
      if (!(event.ctrlKey || event.metaKey) || isEditableTarget(event.target)) return;

      const key = event.key.toLowerCase();
      if (key === "z" && !event.shiftKey) {
        event.preventDefault();
        history.undo();
      } else if (key === "y" || (key === "z" && event.shiftKey)) {
        event.preventDefault();
        history.redo();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [dataGraph, enabled, undoToken]);

  return { undoRedoScope, claimUndo };
}
