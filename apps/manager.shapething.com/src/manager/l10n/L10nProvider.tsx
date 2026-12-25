import { LocalizationProvider, ReactLocalization } from "@fluent/react";
import type { BCP47, LocaleLoaderOverrides } from "@shapething/shacl-renderer";
import { createContext, use, useDeferredValue, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { loadBundles } from "./loadBundles.ts";
import { DEFAULT_LOCALE, mergeLocaleLoaders, negotiateLocale } from "./locales.ts";

// The negotiated interface locale, so the renderers the manager shows use the same one.
export const InterfaceLanguageContext = createContext<BCP47>(DEFAULT_LOCALE);

// The manager's own strings, for a widget of the manager in a form of the renderer: there Localized has
// the renderer's.
export const ManagerL10nContext = createContext<ReactLocalization | undefined>(undefined);

type Props = {
  // Most preferred first.
  languages: BCP47[];
  interfaceLocales?: LocaleLoaderOverrides;
  children: ReactNode;
};

// Suspends while the bundles load. Another language keeps the current bundles on screen meanwhile.
export function L10nProvider({ languages, interfaceLocales, children }: Props) {
  // Taken once, as the renderer does: a host passing its loaders inline would otherwise load the
  // bundles again on every render.
  const [loaders] = useState(() => mergeLocaleLoaders(interfaceLocales));
  const locale = useDeferredValue(negotiateLocale(languages, loaders));
  const bundles = use(loadBundles(locale, loaders));
  const l10n = useMemo(() => new ReactLocalization(bundles), [bundles]);

  return (
    <InterfaceLanguageContext value={locale as BCP47}>
      <ManagerL10nContext value={l10n}>
        <LocalizationProvider l10n={l10n}>{children}</LocalizationProvider>
      </ManagerL10nContext>
    </InterfaceLanguageContext>
  );
}
