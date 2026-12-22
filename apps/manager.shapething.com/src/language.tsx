import { Localized } from "@fluent/react";
import { languageLabels, type BCP47 } from "@shapething/shacl-renderer";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { builtInLocaleLoaders, negotiateLocale } from "./l10n/locales.ts";

// The locales the interface can be shown in: the app's shipped Fluent bundles (a host adding its
// own through `interfaceLocales` would add them here too). The manager and the renderers ship the
// same set.
const locales = Object.keys(builtInLocaleLoaders) as BCP47[];

const storageKey = "st-interface-language";

// The browser's languages, most preferred first: what the interface starts in.
const browserLanguages = (): BCP47[] =>
  typeof navigator === "undefined" ? [] : (navigator.languages as BCP47[]);

// The language the interface starts in: the first of the browser's languages there is a bundle for,
// and English (DEFAULT_LOCALE, en-GB) when there is none.
const defaultLanguage = (): BCP47 =>
  negotiateLocale(browserLanguages(), builtInLocaleLoaders) as BCP47;

const readStored = (): BCP47 | undefined => {
  try {
    const stored = localStorage.getItem(storageKey);
    return stored && stored in builtInLocaleLoaders ? (stored as BCP47) : undefined;
  } catch {
    return undefined;
  }
};

const writeStored = (language: BCP47) => {
  try {
    localStorage.setItem(storageKey, language);
  } catch {
    // Not remembered then; it still applies to this visit.
  }
};

type AppLanguage = {
  // The chosen interface language.
  language: BCP47;
  setLanguage: (language: BCP47) => void;
  // The chosen language, then the browser's: what the app's own text is negotiated from. Not for
  // content labels, which follow the browser's order and the manager's own content language.
  languages: BCP47[];
};

const AppLanguageContext = createContext<AppLanguage>({
  language: "en-GB",
  setLanguage: () => {},
  languages: [],
});

export const useAppLanguage = () => use(AppLanguageContext);

// The interface language of the whole app, chosen from the settings dialog and kept per browser.
export function AppLanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<BCP47>(() => readStored() ?? defaultLanguage());
  const setLanguage = useCallback((next: BCP47) => {
    setLanguageState(next);
    writeStored(next);
  }, []);
  const languages = [language, ...browserLanguages()].filter(
    (code, index, all) => all.indexOf(code) === index,
  );
  return (
    <AppLanguageContext value={{ language, setLanguage, languages }}>{children}</AppLanguageContext>
  );
}

// The globe button in the app bar, next to the manager's search button, and the settings dialog it
// opens.
export function AppSettingsButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Localized id="app-settings-open" attrs={{ title: true, "aria-label": true }}>
        <button type="button" className="st-manager__icon-button" onClick={() => setOpen(true)}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
          </svg>
        </button>
      </Localized>
      {open && <AppSettingsDialog onClose={() => setOpen(false)} />}
    </>
  );
}

// The app's settings, over the app bar. A language picker now; other settings can join it here.
function AppSettingsDialog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { language, setLanguage } = useAppLanguage();
  const id = useId();
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  // Each language's own name (autonym), so the list stays legible whichever one is chosen.
  const labels = languageLabels(locales);
  const sorted = [...locales].sort((a, b) => (labels[a] ?? a).localeCompare(labels[b] ?? b));

  return (
    <dialog ref={dialog} className="app-dialog app-settings-dialog" onClose={onClose}>
      <h2>
        <Localized id="app-settings" />
      </h2>
      <div className="app-settings-dialog__field">
        <label htmlFor={id}>
          <Localized id="app-settings-language" />
        </label>
        {/* The renderer's own select box and arrow (see its theme/select.css), so the picker reads
            as the dropdowns elsewhere in the app; the list follows in app.css where a browser lets
            a select's list be styled. */}
        <div className="st-select-wrapper app-settings-dialog__select">
          <select
            id={id}
            className="st-select"
            value={language}
            onChange={(event) => setLanguage(event.target.value as BCP47)}
          >
            {sorted.map((code) => (
              <option key={code} value={code}>
                {labels[code] ?? code}
              </option>
            ))}
          </select>
          <span className="st-select-arrow" aria-hidden="true" />
        </div>
      </div>
      <p className="app-hint">
        <Localized id="app-settings-language-hint" />
      </p>
      <div className="app-dialog__actions">
        <button type="button" className="st-button" onClick={() => dialog.current?.close()}>
          <Localized id="app-settings-close" />
        </button>
      </div>
    </dialog>
  );
}
