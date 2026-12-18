import type { StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";

type Story = StoryObj<ShaclRendererProps>;

// st:searchValues (an rdf:List, same syntax as sh:in) is a search source, not a hint: shui:IRIEditor
// searches the IRIs it names alongside the ones its graphs hold, but - unlike st:suggestedValues -
// only once something is typed, under the heading its bundle's rdfs:label names. See
// structure/constraintResolutions.ts and helpers/suggestedValues.ts.
export default {
  title: "Specifications/ShapeThing (living document)/Predicates/st:searchValues",
  component: ShaclRenderer,
};

export const stSearchValues: Story = {
  name: "shui:IRIEditor searches a host's own IRIs, in their own group",
  args: argsByTestFile("st-search-values.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const field = await canvas.findByRole("combobox", { name: "Graph" });

    // Not a suggestion: a bare focus offers nothing.
    await userEvent.click(field);
    expect(canvasElement.querySelector('[data-group="search"]')).toBeNull();
    expect(canvas.queryByText("Suggested")).toBeNull();

    // Typing searches them, under the group the bundle names.
    await userEvent.type(field, "model");
    const option = await waitFor(() => {
      const element = canvasElement.querySelector<HTMLElement>('[data-group="search"]');
      if (!element) throw new Error("No search value offered");
      return element;
    });
    expect(option.textContent).toContain("http://example.org/model-graph");
    expect(canvas.getByText("Graphs in this project")).toBeInTheDocument();

    await userEvent.click(option);
    expect(field).toHaveValue("http://example.org/model-graph");
  },
};
