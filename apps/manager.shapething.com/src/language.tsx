import { Localized } from "@fluent/react";
import { languageLabels, type BCP47 } from "@shapething/shacl-renderer";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Dialog, DialogActions, useDialog } from "./manager/index.tsx";
import { builtInLocaleLoaders, negotiateLocale } from "./l10n/locales.ts";

// The locales the interface can be shown in: the app's shipped Fluent bundles (a host adding its
// own through `interfaceLocales` would add them here too). The manager and the renderers ship the
// same set.
const locales = Object.keys(builtInLocaleLoaders) as BCP47[];

const storageKey = "st-interface-language";

const subscribeToBrowserLanguages = (onChange: () => void) => {
  window.addEventListener("languagechange", onChange);
  return () => window.removeEventListener("languagechange", onChange);
};

// The browser's languages, most preferred first, also when they change while the app is open. As one
// string, as a browser may give another array each time.
function useBrowserLanguages(): BCP47[] {
  const joined = useSyncExternalStore(subscribeToBrowserLanguages, () =>
    navigator.languages.join(" "),
  );
  return useMemo(() => joined.split(" ").filter(Boolean) as BCP47[], [joined]);
}

// The language the browser asks for: the bundle found for its languages (RFC 4647 lookup), and
// English (DEFAULT_LOCALE, en-GB) when there is none.
const browserLanguage = (languages: BCP47[]): BCP47 =>
  negotiateLocale(languages, builtInLocaleLoaders) as BCP47;

const readStored = (): BCP47 | undefined => {
  try {
    const stored = localStorage.getItem(storageKey);
    return stored && stored in builtInLocaleLoaders ? (stored as BCP47) : undefined;
  } catch {
    return undefined;
  }
};

const writeStored = (language: BCP47 | undefined) => {
  try {
    if (language) localStorage.setItem(storageKey, language);
    else localStorage.removeItem(storageKey);
  } catch {
    // Not remembered then; it still applies to this visit.
  }
};

type AppLanguage = {
  // The interface language: the chosen one, else the browser's.
  language: BCP47;
  // The one chosen in the settings dialog; undefined while the browser decides.
  chosen: BCP47 | undefined;
  setChosen: (language: BCP47 | undefined) => void;
  // The interface language, then the browser's: for the app's own text and for content labels.
  languages: BCP47[];
};

const AppLanguageContext = createContext<AppLanguage>({
  language: "en-GB",
  chosen: undefined,
  setChosen: () => {},
  languages: [],
});

export const useAppLanguage = () => use(AppLanguageContext);

// The interface language of the whole app: the browser's, unless another is chosen in the settings
// dialog, which is kept per browser.
export function AppLanguageProvider({ children }: { children: ReactNode }) {
  const preferred = useBrowserLanguages();
  const [chosen, setChosenState] = useState(readStored);
  const setChosen = useCallback((next: BCP47 | undefined) => {
    setChosenState(next);
    writeStored(next);
  }, []);
  const language = chosen ?? browserLanguage(preferred);
  const languages = useMemo(() => [...new Set([language, ...preferred])], [language, preferred]);
  // For what reads the page: a screen reader, hyphenation, the browser's own translation.
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  return (
    <AppLanguageContext value={{ language, chosen, setChosen, languages }}>
      {children}
    </AppLanguageContext>
  );
}

// Opens the settings dialog. On the body: what is around the button has sizes and colours of its own.
function useSettingsDialog() {
  const [open, setOpen] = useState(false);
  return {
    openSettings: () => setOpen(true),
    dialog:
      open && createPortal(<AppSettingsDialog onClose={() => setOpen(false)} />, document.body),
  };
}

const Globe = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <path d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
  </svg>
);

// The globe button in the app bar, next to the manager's search button.
export function AppSettingsButton() {
  const { openSettings, dialog } = useSettingsDialog();
  return (
    <>
      <Localized id="app-settings-open" attrs={{ title: true, "aria-label": true }}>
        <button type="button" className="st-manager__icon-button" onClick={openSettings}>
          <Globe />
        </button>
      </Localized>
      {dialog}
    </>
  );
}

// The same in the footer of the start screen, which has no app bar: with the language it is in, by
// that language's own name.
export function FooterLanguageButton() {
  const { language } = useAppLanguage();
  const { openSettings, dialog } = useSettingsDialog();
  return (
    <>
      <button type="button" className="app-footer__language" onClick={openSettings}>
        <Globe />
        <span className="st-visually-hidden">
          <Localized id="app-settings-language" />:{" "}
        </span>
        {languageLabels(locales)[language] ?? language}
      </button>
      {dialog}
    </>
  );
}

// The app's settings, over the app bar. A language picker now; other settings can join it here.
function AppSettingsDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog
      title={<Localized id="app-settings" />}
      size="small"
      className="app-dialog app-settings-dialog"
      onClose={onClose}
    >
      <AppSettingsForm />
    </Dialog>
  );
}

function AppSettingsForm() {
  const dialog = useDialog();
  const { chosen, setChosen } = useAppLanguage();
  // "" for the browser's language.
  const [picked, setPicked] = useState<BCP47 | "">(chosen ?? "");
  const id = useId();

  // Each language's own name (autonym), so the list stays legible whichever one is chosen.
  const labels = languageLabels(locales);
  const sorted = [...locales].sort((a, b) => (labels[a] ?? a).localeCompare(labels[b] ?? b));

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        setChosen(picked || undefined);
        dialog?.close();
      }}
    >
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
            value={picked}
            onChange={(event) => {
              setPicked(event.target.value as BCP47 | "");
              dialog?.setDirty(event.target.value !== (chosen ?? ""));
            }}
          >
            <Localized id="app-settings-language-browser">
              <option value="" />
            </Localized>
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
      <DialogActions>
        <button type="submit" className="st-button st-button--primary">
          <Localized id="save" />
        </button>
      </DialogActions>
    </form>
  );
}
