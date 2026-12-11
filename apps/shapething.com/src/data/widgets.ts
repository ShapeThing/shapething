// The widgets of @shapething/shacl-renderer, for its widget pages (see the widget pages in
// src/data/docs.ts). A widget is a folder in src/widgets/implementations/{prefix}/{kind}/{Name} of
// the package: its score.ttl (editors, viewers and facets) or meta.ttl (groups) gives its name and
// description, and its stories file its first story, whose fixture of the same name is shown live
// on its page.
import { Parser } from "n3";
import { expandPrefixedName } from "./namespaces";

export type WidgetKind = "editors" | "viewers" | "facets" | "groups";

export type Widget = {
  // sh:PropertyGroup
  name: string;
  prefix: string;
  kind: WidgetKind;
  label?: string;
  description?: string;
  // Whether the renderer picks it on its own when it fits a property best (its score.ttl has a
  // shui:WidgetScore). Without, only a shape that names it gets it. Groups go by their type.
  scored: boolean;
  // The id of its first story in the Storybook.
  story: string;
  // Whether that story turns on enableMissingShapesGeneration, as st:AddPropertyGroup's does.
  generatesMissingShapes: boolean;
  // The fixture of that story: shapes and data in one Turtle file, with <#shape> and <#data>.
  fixture: { url: string; turtle: string; file: string };
};

const folder = "../../../../packages/shacl-renderer/src/widgets/implementations";

const graphs = import.meta.glob<string>(
  "../../../../packages/shacl-renderer/src/widgets/implementations/*/*/*/{score,meta}.ttl",
  { query: "?raw", import: "default", eager: true },
);
const stories = import.meta.glob<string>(
  "../../../../packages/shacl-renderer/src/widgets/implementations/*/*/*/*.stories.tsx",
  { query: "?raw", import: "default", eager: true },
);
const fixtures = import.meta.glob<string>(
  "../../../../packages/shacl-renderer/src/widgets/implementations/*/*/*/*.ttl",
  { query: "?raw", import: "default", eager: true },
);
const fixtureUrls = import.meta.glob<string>(
  "../../../../packages/shacl-renderer/src/widgets/implementations/*/*/*/*.ttl",
  { query: "?url", import: "default", eager: true },
);

const RDFS = "http://www.w3.org/2000/01/rdf-schema#";

const english = (turtle: string, subject: string, predicate: string) =>
  new Parser()
    .parse(turtle)
    .find(
      (quad) =>
        quad.subject.value === subject &&
        quad.predicate.value === RDFS + predicate &&
        quad.object.termType === "Literal" &&
        quad.object.language === "en",
    )?.object.value;

// Storybook's id of a story: its title and the words of its export name, such as
// "Specifications/SHACL core 1.2/8.7 sh:group" and shPropertyGroup, in lower case joined by dashes.
const sanitize = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
const words = (exportName: string) =>
  exportName
    .replace(/([a-z])([A-Z0-9])/g, "$1 $2")
    .replace(/([0-9])([a-zA-Z])/g, "$1 $2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1 $2");
const storyId = (source: string, path: string) => {
  const title = source.match(/title:\s*"([^"]+)"/)?.[1];
  const exportName = source.match(/export const (\w+)\s*:\s*Story\b/)?.[1];
  if (!title || !exportName) throw new Error(`No title or story in ${path}`);
  return `${sanitize(title)}--${sanitize(words(exportName))}`;
};

export const widgets: Widget[] = Object.entries(graphs)
  .map(([path, turtle]) => {
    const [prefix, kind, name] = path.split("/").slice(-4, -1);
    const iri = expandPrefixedName(`${prefix}:${name}`)?.iri;
    if (!iri) throw new Error(`Unknown prefix of the widget ${prefix}:${name}`);
    const storiesPath = Object.keys(stories).find((story) =>
      story.startsWith(`${folder}/${prefix}/${kind}/${name}/`),
    );
    if (!storiesPath) throw new Error(`No stories for the widget ${prefix}:${name}`);
    const fixturePath = storiesPath.replace(/\.stories\.tsx$/, ".ttl");
    return {
      name: `${prefix}:${name}`,
      prefix,
      kind: kind as WidgetKind,
      label: english(turtle, iri, "label"),
      description: english(turtle, iri, "comment"),
      scored: new Parser()
        .parse(turtle)
        .some((quad) => quad.object.value === "http://www.w3.org/ns/shacl-ui/WidgetScore"),
      story: storyId(stories[storiesPath], storiesPath),
      generatesMissingShapes: stories[storiesPath].includes("enableMissingShapesGeneration: true"),
      fixture: {
        url: fixtureUrls[fixturePath],
        turtle: fixtures[fixturePath],
        file: fixturePath.split("/").at(-1)!,
      },
    };
  })
  .sort((a, b) => (a.label ?? a.name).localeCompare(b.label ?? b.name));
