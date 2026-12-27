import { FluentBundle, FluentResource } from "@fluent/bundle";
import { expect, test } from "vite-plus/test";
import { builtInLocaleLoaders } from "../l10n/locales.ts";
import { searchTopics } from "./searchTopics.ts";

const bundle = new FluentBundle("en-GB");
bundle.addResource(new FluentResource(await builtInLocaleLoaders["en-GB"]!()));
const search = (query: string) =>
  searchTopics(query, (id) => bundle.formatPattern(bundle.getMessage(id)!.value!));

test("an explanation is found by its title, then by its texts", () => {
  const [first] = search("node sh");
  expect(first).toMatchObject({ topic: { id: "node-shape" }, isTitle: true, about: undefined });
  const byText = search("rijksdriehoek");
  expect(byText).toMatchObject([
    { topic: { id: "map" }, isTitle: false, about: "Where things are" },
  ]);
  expect(search(" ")).toEqual([]);
  expect(search("nothing-called-this")).toEqual([]);
});
