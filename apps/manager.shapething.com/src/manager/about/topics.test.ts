import { FluentBundle, FluentResource } from "@fluent/bundle";
import { Parser } from "n3";
import { expect, test } from "vite-plus/test";
import { builtInLocaleLoaders } from "../l10n/locales.ts";
import { itemKindMessage } from "../app/SubjectHeading.tsx";
import { visualisationShapes } from "../visualisations/shapes.ts";
import { sh } from "@shapething/shacl-renderer";
import { linksIn } from "./Prose.tsx";
import { topicById, topicGroups, topicOf, topics, topicTitle } from "./topics.ts";

const bundleOf = async (locale: string) => {
  const bundle = new FluentBundle(locale);
  const errors = bundle.addResource(new FluentResource(await builtInLocaleLoaders[locale]!()));
  expect(errors).toEqual([]);
  return bundle;
};

test.each(["en-GB", "nl-NL"])(
  "every topic has its texts, with links that lead somewhere (%s)",
  async (locale) => {
    const bundle = await bundleOf(locale);
    const textOf = (id: string) => {
      const pattern = bundle.getMessage(id)?.value;
      expect(pattern, id).toBeTruthy();
      return bundle.formatPattern(pattern!);
    };
    for (const group of topicGroups) {
      for (const link of linksIn(textOf(`about-group-${group}-intro`)))
        expect(topicById(link), link).toBeDefined();
    }
    for (const topic of topics) {
      textOf(topicTitle(topic));
      const texts = [
        `about-${topic.id}-short`,
        `about-${topic.id}-intro`,
        `about-${topic.id}-uses`,
      ];
      if (topic.history) texts.push(`about-history-${topic.history}`);
      if (topic.layer) texts.push(`about-layer-${topic.layer}`);
      for (const link of texts.map(textOf).flatMap(linksIn))
        expect(topicById(link), link).toBeDefined();
    }
  },
);

test("related topics exist, and none is its own", () => {
  for (const { id, related } of topics) {
    for (const other of related) expect(topicById(other), `${id}: ${other}`).toBeDefined();
    expect(related).not.toContain(id);
  }
});

test("everything that can be made in a visualisations graph has a topic", () => {
  const types = visualisationShapes()
    .getQuads(null, sh("targetClass"))
    .map(({ object }) => object)
    .filter((type) => type.termType === "NamedNode" && itemKindMessage(type));
  expect(types.length).toBeGreaterThan(9);
  for (const type of types) expect(topicOf(type), type.value).toBeDefined();
});

test("the examples are Turtle", () => {
  const prefixes = ["owl", "rdf", "rdfs", "sh", "st", "xsd", "ex", "dcat", "dcterms"]
    .map((prefix) => `@prefix ${prefix}: <http://example.org/${prefix}#> .`)
    .join("\n");
  for (const { id, example } of topics) {
    if (example)
      expect(new Parser().parse(`${prefixes}\n${example}`).length, id).toBeGreaterThan(1);
  }
});
