import { examples } from "./playground";

type ExampleId = (typeof examples)[number]["id"];

// The ShapeThing packages, each with a page at /documentation/{directory} made from
// packages/{directory}/docs/index.md, and its other doc pages from that folder.
export type Package = {
  name: string;
  // The name for people, as in the menu: "SHACL renderer".
  title: string;
  directory: string;
  summary: string;
  // Its tab in the playground, when it has one.
  example?: ExampleId;
};

// Name and description (the summary) come from packages/*/package.json, the rest from the
// frontmatter of packages/*/docs/index.md.
type Manifest = { name: string; description: string };
type Frontmatter = { title: string; order: number; example?: ExampleId };

const manifests = import.meta.glob<Manifest>("../../../../packages/*/package.json", {
  eager: true,
  import: "default",
});
const indexes = import.meta.glob<Frontmatter>("../../../../packages/*/docs/index.md", {
  eager: true,
  import: "frontmatter",
});

export const packages: Package[] = Object.entries(indexes)
  .map(([path, { title, order, example }]) => {
    const directory = path.split("/").at(-3)!;
    const { name, description } = manifests[`../../../../packages/${directory}/package.json`];
    return { name, title, directory, summary: description, example, order };
  })
  .sort((a, b) => a.order - b.order)
  .map(({ order: _order, ...pkg }) => pkg);

export const packageHref = (pkg: Package) => `/documentation/${pkg.directory}`;
export const docsHref = (pkg: Package, doc: string) => `/documentation/${pkg.directory}/${doc}`;
export const playgroundHref = (pkg: Package) => pkg.example && `/playground#${pkg.example}`;
