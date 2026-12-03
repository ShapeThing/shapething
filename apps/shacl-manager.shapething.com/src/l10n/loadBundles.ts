import { FluentBundle, FluentResource } from "@fluent/bundle";
import type { LocaleLoader } from "@shapething/shacl-renderer";
import { fallbackLocale } from "./locales.ts";

// By loader first, then locale: a host's override of a locale gets its own bundle. Each promise is
// kept, so `use()` gets the same one on every render.
const bundleCache = new WeakMap<LocaleLoader, Map<string, Promise<FluentBundle>>>();

const buildBundle = async (locale: string, loader: LocaleLoader): Promise<FluentBundle> => {
  const bundle = new FluentBundle(locale);
  bundle.addResource(new FluentResource(await loader()));
  return bundle;
};

const getBundle = (locale: string, loader: LocaleLoader): Promise<FluentBundle> => {
  let byLocale = bundleCache.get(loader);
  if (!byLocale) {
    byLocale = new Map();
    bundleCache.set(loader, byLocale);
  }
  const cached = byLocale.get(locale);
  if (cached) return cached;

  const bundle = buildBundle(locale, loader);
  byLocale.set(locale, bundle);
  // A failed load (e.g. a host's loader that fetches) is tried again next time.
  const entries = byLocale;
  bundle.catch(() => {
    if (entries.get(locale) === bundle) entries.delete(locale);
  });
  return bundle;
};

const bundlesCache = new Map<string, Promise<FluentBundle[]>>();
const loaderIds = new WeakMap<LocaleLoader, number>();
let nextLoaderId = 0;
const loaderId = (loader: LocaleLoader) => {
  if (!loaderIds.has(loader)) loaderIds.set(loader, nextLoaderId++);
  return loaderIds.get(loader)!;
};

// The bundles for `locale` (one of `loaders`), in fallback order: that locale's first, then the
// fallback locale's, so a message it lacks still resolves. The same promise for the same input.
export const loadBundles = (
  locale: string,
  loaders: Record<string, LocaleLoader>,
): Promise<FluentBundle[]> => {
  const fallback = fallbackLocale(loaders);
  const locales = locale === fallback ? [locale] : [locale, fallback];
  const key = locales.map((code) => `${code}:${loaderId(loaders[code]!)}`).join(" ");
  let bundles = bundlesCache.get(key);
  if (!bundles) {
    bundles = Promise.all(locales.map((code) => getBundle(code, loaders[code]!)));
    bundlesCache.set(key, bundles);
    const loading = bundles;
    loading.catch(() => {
      if (bundlesCache.get(key) === loading) bundlesCache.delete(key);
    });
  }
  return bundles;
};
