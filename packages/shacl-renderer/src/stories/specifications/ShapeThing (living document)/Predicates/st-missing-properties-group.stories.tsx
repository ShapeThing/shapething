import type { StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment } from "@/environment.ts";

type Story = StoryObj<ShaclRendererProps>;

// st:missingPropertiesGroup on a node shape rendered with enableMissingShapesGeneration: the
// properties generated for the focus node's data that the shape doesn't cover go in this group,
// on this shape itself (see preprocess/shapes.ts's addMissingShapes).
export default {
  title: "Specifications/ShapeThing (living document)/Predicates/st:missingPropertiesGroup",
  component: ShaclRenderer,
  args: minimalEnvironment,
};

export const stMissingPropertiesGroup: Story = {
  name: "The generated properties go in the group of the shape",
  args: {
    ...argsByTestFile("st-missing-properties-group.ttl", import.meta.url),
    enableMissingShapesGeneration: true,
  } as ShaclRendererProps,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const name = await canvas.findByDisplayValue("Wilma Brouwershaven", {}, { timeout: 5000 });

    const rest = await canvas.findByRole("group", { name: "Everything else" });
    await expect(within(rest).findByDisplayValue("wilma@example.org")).resolves.toBeVisible();
    await expect(within(rest).findByDisplayValue("+31 20 555 0134")).resolves.toBeVisible();
    // The declared name stays where the shape puts it, outside the group.
    expect(rest).not.toContainElement(name);
  },
};
