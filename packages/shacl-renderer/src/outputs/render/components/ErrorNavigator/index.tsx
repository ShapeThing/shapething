import { Localized } from "@fluent/react";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { ArrowDown, ArrowUp } from "@/helpers/icons.tsx";
import {
  errorTargets,
  goToError,
  positionFrom,
  type ErrorTarget,
} from "@/outputs/render/components/ErrorNavigator/errorTargets.ts";
import "./style.css";

/**
 * Whether the <form> around `ref` has any sh:Violation to show, be it in a collapsed group or another
 * tab - read from the rendered form, see errorTargets.
 */
export function useFormShowsErrors(ref: RefObject<HTMLElement | null>): boolean {
  const [hasErrors, setHasErrors] = useState(false);

  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setHasErrors(errorTargets(form).length > 0));
    };
    const observer = new MutationObserver(update);
    observer.observe(form, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-severity", "aria-selected", "open", "hidden"],
    });
    update();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [ref]);

  return hasErrors;
}

/**
 * Up/down buttons stepping focus to the previous/next field with an error, shown only while the
 * form has any. A collapsed group or a tab it is in is opened on the way. "Next" is relative to
 * whatever currently has focus in the form, so after the user tabs or clicks somewhere the arrows
 * carry on from there.
 */
export default function ErrorNavigator() {
  const ref = useRef<HTMLDivElement>(null);
  const lastTargetRef = useRef<HTMLElement | null>(null);
  const hasErrors = useFormShowsErrors(ref);

  // Where the user is: clicking an arrow takes the focus off the field they were in.
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const onFocusIn = ({ target }: FocusEvent) => {
      if (target instanceof HTMLElement && !ref.current?.contains(target)) {
        lastTargetRef.current = target;
      }
    };
    form.addEventListener("focusin", onFocusIn);
    return () => form.removeEventListener("focusin", onFocusIn);
  }, []);

  const go = useCallback((direction: 1 | -1) => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const targets = errorTargets(form);
    if (targets.length === 0) return;

    const active = document.activeElement;
    const reference =
      active instanceof HTMLElement && form.contains(active) && !ref.current!.contains(active)
        ? active
        : lastTargetRef.current?.isConnected
          ? lastTargetRef.current
          : null;

    // The one the user is already in is skipped both ways.
    const isAt = (position: 1 | -1) => (target: ErrorTarget) =>
      !!reference && positionFrom(reference, target) === position;
    const target =
      direction === 1
        ? (targets.find(isAt(1)) ?? targets[0])
        : (targets.findLast(isAt(-1)) ?? targets.at(-1)!);

    lastTargetRef.current = target.element;
    void goToError(target, direction).then((reached) => {
      if (reached) lastTargetRef.current = reached;
    });
  }, []);

  return (
    <div ref={ref} className="st-error-navigator" hidden={!hasErrors}>
      <Localized id="error-navigator-previous" attrs={{ "aria-label": true, title: true }}>
        <button
          type="button"
          className="st-button st-button--severity severity-error"
          aria-label="Previous error"
          title="Previous error"
          onClick={() => go(-1)}
        >
          <ArrowUp />
        </button>
      </Localized>
      <Localized id="error-navigator-next" attrs={{ "aria-label": true, title: true }}>
        <button
          type="button"
          className="st-button st-button--severity severity-error"
          aria-label="Next error"
          title="Next error"
          onClick={() => go(1)}
        >
          <ArrowDown />
        </button>
      </Localized>
    </div>
  );
}
