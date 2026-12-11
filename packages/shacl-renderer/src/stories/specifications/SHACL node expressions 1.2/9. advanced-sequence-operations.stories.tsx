import type { StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment } from "@/environment.ts";

type Story = StoryObj<ShaclRendererProps>;

// SHACL 1.2 Node Expressions (https://w3c.github.io/data-shapes/shacl12-node-expr/): a property's
// sh:values derives its values from the data instead of stating them. View mode shows them; the
// renderer compiles each expression to SPARQL and runs it against the dataGraph (see
// src/nodeExpressions/). The draft's headings carry no numbers; these follow their order.
//
// 9.2 FindFirst and 9.3 MatchAll need SHACL validation, which isn't compiled to SPARQL yet.
export default {
  title: "Specifications/SHACL node expressions 1.2/9. Advanced Sequence Operations",
  component: ShaclRenderer,
  args: { ...minimalEnvironment, mode: "view" },
};

export const FlatMapExpressions: Story = {
  name: "9.1 FlatMap Expressions",
  args: argsByTestFile("9.1 flat-map-expressions.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.findByText("Mira: Sourdough")).resolves.toBeVisible();
    await expect(canvas.findByText("Tobi: Croissants")).resolves.toBeVisible();
    await expect(canvas.findByText("Lune: Sourdough")).resolves.toBeVisible();
  },
};
