import type { StoryObj } from "@storybook/react-vite";
import { RdfStore } from "rdf-stores";
import { expect, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile, fixtureUrl } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment } from "@/environment.ts";
import { parseRdfText } from "@/helpers/parseRdfText.ts";

type Story = StoryObj<ShaclRendererProps>;

// st:classIn is a facet filter shape predicate, written by st:SubClassFacet: it filters on values
// that are one of the given classes or any of their rdfs:subClassOf descendants. A table given the
// filter shape (Environment.filterShape) lists only the resources it matches.
export default {
  title: "Specifications/ShapeThing (living document)/Predicates/st:classIn",
  component: ShaclRenderer,
  args: { ...minimalEnvironment, mode: "table" },
};

export const stClassIn: Story = {
  name: "A table lists only the string instruments",
  args: argsByTestFile("st-class-in.ttl", import.meta.url),
  // The filter shape is a store, not an arg: args are compared as JSON, which a store is not.
  loaders: [
    async () => {
      const url = fixtureUrl("st-class-in-filter.ttl", import.meta.url);
      const filterShape = RdfStore.createDefault();
      const text = await (await fetch(url)).text();
      for (const quad of await parseRdfText(text, { path: url.href, baseIRI: url.href })) {
        filterShape.addQuad(quad);
      }
      return { filterShape };
    },
  ],
  render: (args, { loaded }) => (
    <ShaclRenderer {...args} filterShape={loaded.filterShape as RdfStore} />
  ),
  play: async ({ canvasElement }) => {
    const table = await within(canvasElement).findByRole("table", {}, { timeout: 5000 });
    await within(table).findByText("Pedal harp");
    // A subclass of the given class counts too.
    expect(within(table).getByText("Student cello")).toBeVisible();
    await waitFor(() => expect(within(table).queryByText("Pocket trumpet")).toBeNull());
  },
};
