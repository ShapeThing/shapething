import type { BCP47 } from "@shapething/shacl-renderer";
import { Suspense, useEffect, useRef } from "react";
import { MemoryRouter, useSearchParams } from "react-router";
import { ABOUT_PARAM, aboutLink } from "../app/paths.ts";
import { L10nProvider } from "../l10n/L10nProvider.tsx";
import { AboutFlyOut } from "./About.tsx";

type HelpDialogProps = {
  // The one it opens on (topics.ts), the list of them without one.
  topic?: string;
  // Most preferred first.
  languages: BCP47[];
  onClose: () => void;
};

// The building blocks for a host to open where no graph is, so without the manager's own pages: a router of
// its own has what the URL has there. Open from mount.
export function HelpDialog({ topic, languages, onClose }: HelpDialogProps) {
  return (
    <Suspense>
      <L10nProvider languages={languages}>
        <MemoryRouter initialEntries={[{ pathname: "/", ...aboutLink(topic) }]}>
          <AboutFlyOut />
          <Closing onClose={onClose} />
        </MemoryRouter>
      </L10nProvider>
    </Suspense>
  );
}

// The fly-out closes by leaving the URL that has it.
function Closing({ onClose }: { onClose: () => void }) {
  const [params] = useSearchParams();
  const isOpen = params.has(ABOUT_PARAM);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!isOpen) close.current();
  }, [isOpen]);
  return null;
}
