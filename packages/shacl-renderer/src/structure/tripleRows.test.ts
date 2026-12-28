import { expect, test } from "vite-plus/test";
import { RdfStore } from "rdf-stores";
import { factory } from "@/helpers/factory.ts";
import { rdf, rdfs } from "@/helpers/namespaces.ts";
import { matchesSearch, reconcileRows, searchTexts, tripleRows } from "@/structure/tripleRows.ts";

const ex = (name: string) => factory.namedNode(`http://example.org/${name}`);
const label = (subject: string, text: string) =>
  factory.quad(ex(subject), rdfs("label"), factory.literal(text));
const storeOf = (...quads: ReturnType<typeof label>[]) => {
  const store = RdfStore.createDefault();
  for (const quad of quads) store.addQuad(quad);
  return store;
};
const objects = (rows: { triple: { object: { value: string } } }[]) =>
  rows.map(({ triple }) => triple.object.value);

test("tripleRows has every triple, by subject, its types first and blank nodes last", () => {
  const blank = factory.blankNode("x");
  const rows = tripleRows(
    storeOf(
      factory.quad(blank, rdfs("label"), factory.literal("blank")),
      label("b", "untyped"),
      label("a", "typed"),
      factory.quad(ex("a"), rdf("type"), ex("Thing")),
    ),
    {},
  );
  expect(rows.map(({ object }) => object.value)).toEqual([
    "http://example.org/Thing",
    "typed",
    "untyped",
    "blank",
  ]);
});

test("tripleRows leaves out imports, and other graphs than namedGraph", () => {
  const own = factory.quad(ex("a"), rdfs("label"), factory.literal("own"), ex("own"));
  const other = factory.quad(ex("a"), rdfs("label"), factory.literal("other"), ex("other"));
  const store = storeOf(own, other, label("a", "written"));
  const texts = (scope: Parameters<typeof tripleRows>[1]) =>
    tripleRows(store, scope).map(({ object }) => object.value);
  expect(texts({ namedGraph: ex("own") })).toEqual(["own", "written"]);
  expect(texts({ importedDataGraph: storeOf(other) })).toEqual(["own", "written"]);
});

test("reconcileRows keeps an edited triple in its row", () => {
  const before = reconcileRows([], [label("a", "one"), label("a", "two"), label("b", "three")], "");
  const after = reconcileRows(
    before,
    [label("a", "two"), label("a", "zzz"), label("b", "three")],
    "one",
  );
  expect(objects(after)).toEqual(["zzz", "two", "three"]);
  expect(after.map(({ id }) => id)).toEqual(before.map(({ id }) => id));
  expect(after[0].changedDuring).toBe("one");
});

test("reconcileRows adds a triple after its subject's others, and a new subject first", () => {
  const before = reconcileRows([], [label("a", "one"), label("b", "two")], "");
  const after = reconcileRows(
    before,
    [label("a", "one"), label("a", "new"), label("b", "two"), label("c", "first")],
    "",
  );
  expect(objects(after)).toEqual(["first", "one", "new", "two"]);
  expect(objects(reconcileRows(after, [label("b", "two")], ""))).toEqual(["two"]);
});

test("a search finds what a row shows, anywhere in it, and a full IRI by a part with a slash", () => {
  const triple = factory.quad(ex("a"), rdf("type"), ex("Thing"));
  const store = storeOf(triple, label("Thing", "Samenvatting"));
  const [text] = searchTexts([triple], RdfStore.createDefault(), store, {
    e: "http://example.org/",
  });
  const finds = (words: string) => matchesSearch(text, words);
  expect(["e:a", "ype", "envat", "hing vatting"].filter((words) => !finds(words))).toEqual([]);
  expect(finds("vatting nothing")).toBe(false);
  // The prefix is what shows, not what it stands for.
  expect(finds("example")).toBe(false);
  expect(finds("example.org/thing")).toBe(true);
});
