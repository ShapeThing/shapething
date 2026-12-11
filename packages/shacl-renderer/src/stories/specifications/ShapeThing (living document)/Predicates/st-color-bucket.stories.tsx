import type { StoryObj } from "@storybook/react-vite";
import { RdfStore } from "rdf-stores";
import { expect, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile, fixtureUrl } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment } from "@/environment.ts";
import { parseRdfText } from "@/helpers/parseRdfText.ts";

type Story = StoryObj<ShaclRendererProps>;

// st:colorBucket is a facet filter shape predicate, written by st:ColorFacet: it filters on color
// values (st:hue, st:saturation and st:lightness) that fall in the named bucket - red, orange,
// yellow, green, cyan, blue, purple, pink, white, gray or black. A table given the filter shape
// (Environment.filterShape) lists only the resources it matches.
export default {
  title: "Specifications/ShapeThing (living document)/Predicates/st:colorBucket",
  component: ShaclRenderer,
  args: { ...minimalEnvironment, mode: "table" },
};

export const stColorBucket: Story = {
  name: "A table lists only the red products",
  args: argsByTestFile("st-color-bucket.ttl", import.meta.url),
  // The filter shape is a store, not an arg: args are compared as JSON, which a store is not.
  loaders: [
    async () => {
      const url = fixtureUrl("st-color-bucket-filter.ttl", import.meta.url);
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
    await within(table).findByText("Enamel kettle");
    // A hue just below 360 is red as well.
    expect(within(table).getByText("Wool scarf")).toBeVisible();
    await waitFor(() => expect(within(table).queryByText("Glazed mug")).toBeNull());
    // A red hue without saturation is gray, not red.
    expect(within(table).queryByText("Zinc bucket")).toBeNull();
  },
};
