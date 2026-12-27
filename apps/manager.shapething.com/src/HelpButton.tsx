import { Localized } from "@fluent/react";
import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useAppLanguage } from "./language.tsx";
import { HelpDialog } from "./manager/index.tsx";

type HelpButtonProps = {
  // The building block it opens on, the list of them without one.
  topic?: string;
  className?: string;
  children: ReactNode;
};

// Opens the explanation of the building blocks, over the page that is open.
export function HelpButton({ topic, className, children }: HelpButtonProps) {
  const [open, setOpen] = useState(false);
  const { languages } = useAppLanguage();
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        {children}
      </button>
      {open &&
        createPortal(
          <HelpDialog topic={topic} languages={languages} onClose={() => setOpen(false)} />,
          document.body,
        )}
    </>
  );
}

// In the app bar, beside the manager's search button.
export function AppHelpButton() {
  return (
    <HelpButton className="st-manager__icon-button">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 17v.01" />
        <path d="M12 13.5a1.5 1.5 0 0 1 1 -1.5a2.6 2.6 0 1 0 -3 -4" />
      </svg>
      <Localized id="help-open">
        <span className="st-visually-hidden" />
      </Localized>
    </HelpButton>
  );
}
