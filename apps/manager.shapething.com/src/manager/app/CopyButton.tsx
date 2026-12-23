import { Localized } from "@fluent/react";
import { useEffect, useState } from "react";

// How long the check mark stands in for the copy icon.
const COPIED_MS = 2000;

// A small icon button that puts `text` on the clipboard, with a check mark once it is there.
// `label` is the message id of its name.
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timeout = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timeout);
  }, [copied]);

  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
  };
  return (
    <>
      <Localized id={label} attrs={{ "aria-label": true, title: true }}>
        <button type="button" className="st-manager__icon-button st-copy-button" onClick={copy}>
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
            {copied ? (
              <path d="M5 12l5 5l10 -10" />
            ) : (
              <>
                <path d="M8 10a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-8a2 2 0 0 1 -2 -2z" />
                <path d="M16 8v-2a2 2 0 0 0 -2 -2h-8a2 2 0 0 0 -2 2v8a2 2 0 0 0 2 2h2" />
              </>
            )}
          </svg>
        </button>
      </Localized>
      <span role="status" className="st-visually-hidden">
        {copied && <Localized id="turtle-copied" />}
      </span>
    </>
  );
}
