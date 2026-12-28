// The block of each package on the homepage: a heading, what it gives you, and a short piece of
// code or a screenshot. Name, summary and links come from packages.ts.
import type { ImageMetadata } from "astro";
import type { packages } from "./packages";

type PackageDirectory = (typeof packages)[number]["directory"];

export type Showcase = {
  heading: string;
  features: string[];
  code?: { file: string; language: "ts" | "tsx"; code: string };
  screenshot?: { image: ImageMetadata; alt: string };
};

export const showcases: Record<PackageDirectory, Showcase> = {
  "shacl-renderer": {
    heading: "Forms and views from one shape",
    features: [
      "Edit, view, facet, table, calendar and list modes",
      "Validation runs live as you type",
      "Widgets chosen per value, replaceable with your own",
      "TypeScript types, plain objects and test data from the same shapes",
    ],
    code: {
      file: "RecipeForm.tsx",
      language: "tsx",
      code: `import { ShaclRenderer } from "@shapething/shacl-renderer";

export const RecipeForm = ({ quads, onSave }) => (
  <ShaclRenderer
    mode="edit"
    shapesGraph={shapes}
    dataGraph={quads}
    focusNode={namedNode("https://example.org/recipes/beef-wellington")}
    nodeShapes={[namedNode("http://example.org/RecipeShape")]}
    onSubmit={({ dataGraph }) => onSave(dataGraph)}
  />
);`,
    },
  },
  "typed-sparql": {
    heading: "Your queries, typed",
    features: [
      "A Vite plugin and a command line tool",
      "Types update as you edit the query",
      "Variables in an OPTIONAL can be undefined",
      "Keep your queries as plain SPARQL",
    ],
    code: {
      file: "recipes.ts",
      language: "ts",
      code: `import recipesQuery from "./recipes.rq";

const recipes = await select(recipesQuery);

for (const recipe of recipes) {
  // Your editor knows name is there and chefName may not be.
  console.log(recipe.name.value, recipe.chefName?.value);
}`,
    },
  },
  "sparql-editor": {
    heading: "A query editor that knows your data",
    features: [
      "Completes graphs, subjects, properties and values that fit",
      "Works with any store or endpoint: you write the lookup",
      "Marks what is wrong with the query as you type",
      "SPARQL 1.2, with help for each keyword on hover",
    ],
    code: {
      file: "QueryForm.tsx",
      language: "tsx",
      code: `import { SparqlEditor } from "@shapething/sparql-editor";

export const QueryForm = ({ query, setQuery, run }) => (
  <SparqlEditor
    value={query}
    onChange={setQuery}
    onRun={run}
    knownPrefixes={{ schema: "http://schema.org/" }}
    // Which terms fit here? Asked while you type.
    suggest={({ position, text, about }) =>
      findTerms({ position, text, types: about.types })
    }
  />
);`,
    },
  },
  "resource-fetcher": {
    heading: "One resource, complete",
    features: [
      "Every triple of a resource, blank nodes included",
      "From a store, a SPARQL endpoint or anything that runs SELECT",
      "A shape can add more, such as the labels of linked resources",
    ],
    code: {
      file: "fetch.ts",
      language: "ts",
      code: `import { ResourceFetcher } from "@shapething/resource-fetcher";

const fetcher = new ResourceFetcher({
  resourceIri: namedNode("https://example.org/recipes/beef-wellington"),
  queryBindings,
});

// The recipe with its ingredient list, which is made of blank nodes.
const { results } = await fetcher.execute();`,
    },
  },
  "text-store": {
    heading: "Fuzzy search in plain SPARQL",
    features: [
      "Wraps any RDF/JS store",
      "Allows typos, with Flexsearch",
      "Search is a triple pattern, the rest of the query works as usual",
      "In memory, in the browser and in Node",
    ],
    code: {
      file: "search.ts",
      language: "ts",
      code: `import { TextStore } from "@shapething/textstore";

const textStore = new TextStore({ store });

await engine.queryBindings(
  \`SELECT ?resource ?name WHERE {
    GRAPH ?resource {
      ?match tsst:search "welington" .
      ?resource schema:name ?name .
    }
  }\`,
  { sources: [textStore] },
);`,
    },
  },
  "local-store": {
    heading: "A folder is your triplestore",
    features: [
      "Every Turtle file is a named graph",
      "Changes are written back to the files, with your prefixes",
      "Query and update it with Comunica",
      "Chrome only: it needs the File System Access API",
    ],
    code: {
      file: "store.ts",
      language: "ts",
      code: `import { LocalStore } from "@shapething/localstore";

const store = new LocalStore({ baseUri: new URL("https://example.org/") });

// Asks the user to pick a folder.
await store.mount();

// chefs/julia-child.ttl is the graph <https://example.org/chefs/julia-child>.
await engine.queryBindings(query, { sources: [store] });`,
    },
  },
};
