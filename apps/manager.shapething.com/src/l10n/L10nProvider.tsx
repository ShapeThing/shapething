import { LocalizationProvider, ReactLocalization } from "@fluent/react";
import { DEFAULT_LOCALE, type BCP47 } from "@shapething/shacl-renderer";
import { createContext, use, useDeferredValue, useMemo } from "react";
import type { ReactNode } from "react";
import { loadBundles } from "./loadBundles.ts";
import { builtInLocaleLoaders, negotiateLocale } from "./locales.ts";

// The negotiated interface locale, so the renderers the app shows use the same one.
export const InterfaceLanguageContext = createContext<BCP47>(DEFAULT_LOCALE);

type Props = {
  // Most preferred first.
  languages: BCP47[];
  children: ReactNode;
};

// As in the manager (see its l10n/L10nProvider.tsx): suspends while the bundles load, another
// language keeps the current bundles on screen meanwhile.
export function L10nProvider({ languages, children }: Props) {
  const locale = useDeferredValue(negotiateLocale(languages, builtInLocaleLoaders));
  const bundles = use(loadBundles(locale, builtInLocaleLoaders));
  const l10n = useMemo(() => new ReactLocalization(bundles), [bundles]);

  return (
    <InterfaceLanguageContext value={locale as BCP47}>
      <LocalizationProvider l10n={l10n}>{children}</LocalizationProvider>
    </InterfaceLanguageContext>
  );
}
