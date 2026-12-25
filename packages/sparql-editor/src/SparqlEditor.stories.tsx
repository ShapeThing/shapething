import type { Meta, StoryObj } from "@storybook/react-vite";
import { DataFactory } from "rdf-data-factory";
import { SparqlEditor } from "./SparqlEditor.tsx";
import type { Suggest, Suggestion } from "./suggest.ts";

const factory = new DataFactory();
const zoo = "http://zoo.example/";
const type = "http://www.w3.org/1999/02/22-rdf-syntax-ns#type";

const named = (name: string, label: string, count?: number): Suggestion => ({
  term: factory.namedNode(zoo + name),
  label,
  ...(count && { count }),
});

// A zoo that was made up, in place of the data of a host.
const terms = {
  graph: [named("animals", "Animals"), named("keepers", "Keepers")],
  subject: [named("nala", "Nala"), named("moos", "Moos"), named("ada", "Ada")],
  class: [named("Animal", "Animal", 42), named("Keeper", "Keeper", 6)],
  predicate: [
    named("name", "Name", 48),
    named("species", "Species", 42),
    named("keeper", "Keeper", 40),
  ],
  value: [named("okapi", "Okapi", 3), named("red-panda", "Red panda", 5)],
};

const suggest: Suggest = async ({ position, predicate, text, namespace }) =>
  terms[position === "value" && predicate === type ? "class" : position].filter(
    ({ term, label }) =>
      (namespace === undefined || term.value.startsWith(namespace)) &&
      `${term.value.slice(zoo.length)} ${label}`.toLowerCase().includes(text.toLowerCase()),
  );

const meta: Meta<typeof SparqlEditor> = {
  title: "SparqlEditor",
  component: SparqlEditor,
  args: {
    value: `SELECT ?animal ?name
WHERE {
  ?animal a zoo:Animal ;
    zoo:name ?name .
}`,
    prefixes: { zoo },
  },
};
export default meta;

type Story = StoryObj<typeof SparqlEditor>;

// Keywords, variables and prefixes only.
export const WithoutData: Story = {};

export const WithSuggestions: Story = { args: { suggest } };

// Picking a term adds its PREFIX.
export const WithKnownPrefixes: Story = {
  args: { suggest, prefixes: {}, knownPrefixes: { zoo }, value: "SELECT * { ?animal  }" },
};
