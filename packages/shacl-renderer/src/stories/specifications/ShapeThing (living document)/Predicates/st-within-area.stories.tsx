import type { StoryObj } from "@storybook/react-vite";
import { RdfStore } from "rdf-stores";
import { expect, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile, fixtureUrl } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment } from "@/environment.ts";
import { parseRdfText } from "@/helpers/parseRdfText.ts";

type Story = StoryObj<ShaclRendererProps>;

// st:withinArea is a facet filter shape predicate, written by st:MapFacet: it filters on geometry
// values within the given area, a GeoSPARQL WKT MultiPolygon. A table given the filter shape
// (Environment.filterShape) lists only the resources it matches.
export default {
  title: "Specifications/ShapeThing (living document)/Predicates/st:withinArea",
  component: ShaclRenderer,
  args: { ...minimalEnvironment, mode: "table" },
};

export const stWithinArea: Story = {
  name: "A table lists only the cottages within the area",
  args: argsByTestFile("st-within-area.ttl", import.meta.url),
  // The filter shape is a store, not an arg: args are compared as JSON, which a store is not.
  loaders: [
    async () => {
      const url = fixtureUrl("st-within-area-filter.ttl", import.meta.url);
      const filterShape = RdfStore.createDefault();
      const text = await (await fetch(url)).text();
      for (const quad of await parseRdfText(text, { path: url.href, baseIRI: url.href })) {
        filterShape.addQuad(quad);
      }
      return { filterShape };
    },
  ],
  render: (args, { loaded }) => (
    <ShaclRenderer {...args} filterGraph={loaded.filterShape as RdfStore} />
  ),
  play: async ({ canvasElement }) => {
    const table = await within(canvasElement).findByRole("table", {}, { timeout: 5000 });
    await within(table).findByText("Edelweiss Hut");
    expect(within(table).getByText("Gull's Rest")).toBeVisible();
    await waitFor(() => expect(within(table).queryByText("Estancia Viento")).toBeNull());
  },
};
