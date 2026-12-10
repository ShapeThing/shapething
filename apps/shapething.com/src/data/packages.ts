import { examples } from "./playground";

type ExampleId = (typeof examples)[number]["id"];

// The ShapeThing packages, each with a page at /packages/{directory} and its documentation from
// packages/{directory}/docs.
export type Package = {
  name: string;
  directory: string;
  summary: string;
  introduction: string;
  // Its tab in the playground, when it has one.
  example?: ExampleId;
};

// Read from packages/*/package.json: description is the summary, shapething holds the rest.
type Manifest = {
  name: string;
  description: string;
  shapething: { order: number; introduction: string; example?: ExampleId };
};

const manifests = import.meta.glob<Manifest>("../../../../packages/*/package.json", {
  eager: true,
  import: "default",
});

export const packages: Package[] = Object.entries(manifests)
  .map(([path, { name, description, shapething }]) => ({
    name,
    directory: path.split("/").at(-2)!,
    summary: description,
    ...shapething,
  }))
  .sort((a, b) => a.order - b.order)
  .map(({ order: _order, ...pkg }) => pkg);

export const packageHref = (pkg: Package) => `/packages/${pkg.directory}`;
export const docsHref = (pkg: Package, doc?: string) =>
  `/packages/${pkg.directory}/docs${doc ? `/${doc}` : ""}`;
export const playgroundHref = (pkg: Package) => pkg.example && `/playground#${pkg.example}`;
