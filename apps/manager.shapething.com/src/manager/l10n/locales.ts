import { DEFAULT_LOCALE, type BCP47, type LocaleLoader } from "@shapething/shacl-renderer";
import type { LocaleLoaderOverrides } from "@shapething/shacl-renderer";
// Inlined as strings, as in the renderer (see its l10n/locales.ts): a host serves no .ftl files.
import aboutEnGB from "./ftl/about.en-GB.ftl?raw";
import aboutNlNL from "./ftl/about.nl-NL.ftl?raw";
import enGB from "./ftl/en-GB.ftl?raw";
import nlNL from "./ftl/nl-NL.ftl?raw";

export { DEFAULT_LOCALE };

// The manager's own interface strings; the renderers it shows bring their own.
export const builtInLocaleLoaders: Record<string, LocaleLoader> = {
  "en-GB": () => Promise.resolve(`${enGB}\n${aboutEnGB}`),
  "nl-NL": () => Promise.resolve(`${nlNL}\n${aboutNlNL}`),
};

// `customLocales` (the `interfaceLocales` prop) over the built-ins: a loader adds or overrides a
// locale, `null` removes a built-in one.
export const mergeLocaleLoaders = (
  customLocales: LocaleLoaderOverrides = {},
): Record<string, LocaleLoader> => {
  const merged: LocaleLoaderOverrides = { ...builtInLocaleLoaders, ...customLocales };
  const result: Record<string, LocaleLoader> = {};
  for (const [locale, loader] of Object.entries(merged)) {
    if (loader) result[locale] = loader;
  }
  return result;
};

const primarySubtag = (locale: string) => locale.split("-")[0]?.toLowerCase();

// A locale in `loaders` for `locale`: the same tag, or else one with the same language ("nl" -> "nl-NL").
export const resolveLocale = (
  locale: string,
  loaders: Record<string, LocaleLoader>,
): string | undefined => {
  if (locale in loaders) return locale;
  const primary = primarySubtag(locale);
  return Object.keys(loaders).find((code) => primarySubtag(code) === primary);
};

// The fallback locale: DEFAULT_LOCALE, or whatever is left when a host removed it.
export const fallbackLocale = (loaders: Record<string, LocaleLoader>): string =>
  DEFAULT_LOCALE in loaders ? DEFAULT_LOCALE : Object.keys(loaders)[0]!;

// The interface language: the first of the preferred `languages` there is a locale for.
export const negotiateLocale = (
  languages: BCP47[],
  loaders: Record<string, LocaleLoader>,
): string => {
  for (const language of languages) {
    const resolved = resolveLocale(language, loaders);
    if (resolved) return resolved;
  }
  return fallbackLocale(loaders);
};
