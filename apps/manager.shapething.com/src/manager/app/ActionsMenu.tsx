import { Localized } from "@fluent/react";
import { useEffect, useId, useRef, type ReactNode } from "react";

// The ⋮ button and the menu it opens: a popover placed under the button by CSS anchor positioning.
// The actions in it are the usual buttons, each with its own dialog; CSS makes them menu rows. The
// dialogs stay inside the popover, so the popover stays open behind them (showModal leaves a
// dialog's popover ancestors open); once one closes, so does the menu.
export function ActionsMenu({ children }: { children: ReactNode }) {
  const id = useId();
  const menu = useRef<HTMLDivElement>(null);

  // A dialog's close event doesn't bubble: it is caught on the way down. Not for a question asked over
  // another dialog, which goes with the menu.
  useEffect(() => {
    const element = menu.current;
    if (!element) return;
    const hide = () => {
      if (!element.querySelector("dialog[open]")) element.hidePopover();
    };
    element.addEventListener("close", hide, true);
    return () => element.removeEventListener("close", hide, true);
  }, []);

  return (
    <>
      <Localized id="more-actions" attrs={{ "aria-label": true, title: true }}>
        <button type="button" className="st-manager__icon-button" popoverTarget={id}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M11 5a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" />
            <path d="M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" />
            <path d="M11 19a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" />
          </svg>
        </button>
      </Localized>
      <div ref={menu} id={id} popover="auto" className="st-actions-menu">
        {children}
      </div>
    </>
  );
}
