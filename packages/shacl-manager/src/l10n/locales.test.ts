import { FluentResource } from "@fluent/bundle";
import type { LocaleLoader } from "@shapething/shacl-renderer";
import { expect, test } from "vite-plus/test";
import { loadBundles } from "./loadBundles.ts";
import {
  builtInLocaleLoaders,
  DEFAULT_LOCALE,
  mergeLocaleLoaders,
  negotiateLocale,
  resolveLocale,
} from "./locales.ts";

const loader: LocaleLoader = () => Promise.resolve("hello = Hello");

const messageIds = async (locale: string) =>
  new FluentResource(await builtInLocaleLoaders[locale]!()).body.map((entry) => entry.id).sort();

test("builtInLocaleLoaders - ships en-GB and nl-NL, inlined (no fetch needed)", async () => {
  expect(Object.keys(builtInLocaleLoaders).sort()).toEqual(["en-GB", "nl-NL"]);
  expect(await builtInLocaleLoaders["en-GB"]!()).toContain("save-changes = Save changes");
  expect(await builtInLocaleLoaders["nl-NL"]!()).toContain("save-changes = Wijzigingen opslaan");
});

test("builtInLocaleLoaders - every locale has the same messages", async () => {
  expect(await messageIds("nl-NL")).toEqual(await messageIds("en-GB"));
});

test("resolveLocale - an exact match wins, else the same primary subtag", () => {
  expect(resolveLocale("nl-NL", { "nl-BE": loader, "nl-NL": loader })).toEqual("nl-NL");
  expect(resolveLocale("nl", { "en-GB": loader, "nl-NL": loader })).toEqual("nl-NL");
  expect(resolveLocale("fr-FR", { "en-GB": loader, "nl-NL": loader })).toBeUndefined();
});

test("negotiateLocale - the first preferred language there is a locale for", () => {
  expect(negotiateLocale(["fr", "nl", "en"], builtInLocaleLoaders)).toEqual("nl-NL");
});

test("negotiateLocale - without one, the default locale", () => {
  expect(negotiateLocale(["fr"], builtInLocaleLoaders)).toEqual(DEFAULT_LOCALE);
  expect(negotiateLocale([], builtInLocaleLoaders)).toEqual(DEFAULT_LOCALE);
});

test("mergeLocaleLoaders - adds, overrides and removes (null) locales", () => {
  const merged = mergeLocaleLoaders({ "fr-FR": loader, "nl-NL": null });
  expect(Object.keys(merged).sort()).toEqual(["en-GB", "fr-FR"]);
  expect(merged["fr-FR"]).toBe(loader);
});

test("loadBundles - a non-default locale comes first, followed by the default", async () => {
  const bundles = await loadBundles("nl-NL", builtInLocaleLoaders);
  expect(bundles.map((bundle) => bundle.locales[0])).toEqual(["nl-NL", "en-GB"]);
});

test("loadBundles - the same promise for the same locale and loaders", () => {
  expect(loadBundles("nl-NL", builtInLocaleLoaders)).toBe(
    loadBundles("nl-NL", builtInLocaleLoaders),
  );
});

test("loadBundles - with the default removed, the remaining locale is the fallback", async () => {
  const bundles = await loadBundles(
    "fr-FR",
    mergeLocaleLoaders({ "en-GB": null, "nl-NL": null, "fr-FR": loader }),
  );
  expect(bundles.map((bundle) => bundle.locales[0])).toEqual(["fr-FR"]);
});
