import type { Term } from "@rdfjs/types";
import { expect, test } from "vite-plus/test";
import { factory } from "@/helpers/factory.ts";
import { sortByLanguage } from "@/helpers/sortByLanguage.ts";

const literal = (value: string, language?: string) => factory.literal(value, language);
const values = (terms: Term[]) =>
  terms.map((term) => `${term.value}@${term.termType === "Literal" ? term.language : ""}`);

test("sortByLanguage - untagged first, then the preferred languages, then the rest by name", () => {
  const terms = [
    literal("Uttryck", "sv"),
    literal("expressie", "nl"),
    literal("plain"),
    literal("Ausdruck", "de"),
    literal("expression", "en"),
    literal("expression", "fr"),
  ];
  // In English: French, German, Swedish.
  expect(values(sortByLanguage(terms, ["nl-NL", "en-GB"], "en-GB"))).toEqual([
    "plain@",
    "expressie@nl",
    "expression@en",
    "expression@fr",
    "Ausdruck@de",
    "Uttryck@sv",
  ]);
});

test("sortByLanguage - names the languages in the display locale", () => {
  const terms = [literal("a", "de"), literal("b", "fr")];
  // In Dutch: Duits before Frans.
  expect(values(sortByLanguage(terms, [], "nl-NL"))).toEqual(["a@de", "b@fr"]);
  const nameOrder = [literal("x", "de"), literal("y", "nl")];
  // English: Dutch < German; Dutch: Duits < Nederlands.
  expect(values(sortByLanguage(nameOrder, [], "en-GB"))).toEqual(["y@nl", "x@de"]);
  expect(values(sortByLanguage(nameOrder, [], "nl-NL"))).toEqual(["x@de", "y@nl"]);
});

test("sortByLanguage - values in the same language keep their order, one language returns as is", () => {
  const terms = [literal("b", "en"), literal("a", "en")];
  expect(sortByLanguage(terms, [], "en-GB")).toBe(terms);
  const mixed = [literal("b", "en"), literal("z", "de"), literal("a", "en")];
  expect(values(sortByLanguage(mixed, ["en"], "en-GB"))).toEqual(["b@en", "a@en", "z@de"]);
});
