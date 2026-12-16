import { Localized } from "@fluent/react";
import { languageLabels, usedLanguages } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { createContext, use, useId, type ReactNode } from "react";
import type { BCP47 } from "@shapething/shacl-renderer";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { InterfaceLanguageContext } from "../l10n/L10nProvider.tsx";
import { useStored } from "./storage.ts";
import { LanguagesContext } from "./termLabel.ts";

// The content language the whole manager shows: labels in the sidebar, lists and headings, and the
// values in every form. "all" shows every translation side by side. The interface text follows the
// browser, separately (L10nProvider).
export type ContentLanguage = BCP47 | "all";

type ContentLanguageState = {
  language: ContentLanguage;
  // The languages the data model's literals use, one per primary subtag.
  languages: BCP47[];
  setLanguage: (language: ContentLanguage) => void;
};

const ContentLanguageContext = createContext<ContentLanguageState>({
  language: "all",
  languages: [],
  setLanguage: () => {},
});

export const useContentLanguage = () => use(ContentLanguageContext);

const primarySubtag = (language: string) => language.split("-")[0].toLowerCase();

// One language per primary subtag, as the renderer offers them (distillLanguages); per store, as
// an edit makes a new one.
const languagesByStore = new WeakMap<RdfStore, BCP47[]>();
function dataModelLanguages(store: RdfStore): BCP47[] {
  let languages = languagesByStore.get(store);
  if (!languages) {
    const seen = new Set<string>();
    languages = usedLanguages(store).filter((language) => {
      const key = primarySubtag(language);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    languagesByStore.set(store, languages);
  }
  return languages;
}

// The first preferred language the data model has, by primary subtag; else its first language.
function defaultLanguage(preferred: BCP47[], languages: BCP47[]): ContentLanguage {
  for (const language of preferred) {
    const match = languages.find(
      (candidate) => primarySubtag(candidate) === primarySubtag(language),
    );
    if (match) return match;
  }
  return languages[0] ?? "all";
}

// Holds the choice, per browser and data model, and puts the chosen language first for every
// label below it.
export function ContentLanguageProvider({ children }: { children: ReactNode }) {
  const { store } = useDataModel();
  const preferred = use(LanguagesContext);
  const languages = dataModelLanguages(store);
  const [stored, setLanguage] = useStored(
    "st-content-language",
    (raw) => (raw ?? undefined) as ContentLanguage | undefined,
    (value) => value ?? "",
  );
  // A stored language the data model no longer has falls back to the default.
  const language =
    stored === "all" || (stored && languages.includes(stored))
      ? stored
      : defaultLanguage(preferred, languages);
  const labelLanguages = language === "all" ? preferred : [language, ...preferred];

  return (
    <ContentLanguageContext value={{ language, languages, setLanguage }}>
      <LanguagesContext value={labelLanguages}>{children}</LanguagesContext>
    </ContentLanguageContext>
  );
}

// The toolbar's picker: "All languages", then the data model's languages, named in the interface
// language. Only when there is more than one language to choose from.
export function ContentLanguageSelect() {
  const { language, languages, setLanguage } = useContentLanguage();
  const interfaceLanguage = use(InterfaceLanguageContext);
  const id = useId();
  if (languages.length < 2) return null;
  const labels = languageLabels(languages, interfaceLanguage);
  const sorted = [...languages].sort((a, b) =>
    (labels[a] ?? a).localeCompare(labels[b] ?? b, interfaceLanguage),
  );

  // A globe before the select, the label read out but not shown: the box reads as the language
  // control on its own. The list is styled in CSS where the browser allows (appearance: base-select).
  return (
    <div className="st-manager__content-language">
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
      </svg>
      <label htmlFor={id} className="st-visually-hidden">
        <Localized id="content-language" />
      </label>
      <select
        id={id}
        value={language}
        onChange={(event) => setLanguage(event.target.value as ContentLanguage)}
      >
        <Localized id="content-language-all">
          <option value="all" />
        </Localized>
        {sorted.map((code) => (
          <option key={code} value={code}>
            {labels[code] ?? code}
          </option>
        ))}
      </select>
    </div>
  );
}
