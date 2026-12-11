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
// 11.2 Nodes Matching and 11.3 ConformsToShape need SHACL validation, which isn't compiled to
// SPARQL yet.
export default {
  title: "Specifications/SHACL node expressions 1.2/11. Miscellaneous Node Expressions",
  component: ShaclRenderer,
  args: { ...minimalEnvironment, mode: "view" },
};

export const InstancesOfExpressions: Story = {
  name: "11.1 InstancesOf Expressions",
  args: argsByTestFile("11.1 instances-of-expressions.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.findByText("Mira")).resolves.toBeVisible();
    await expect(canvas.findByText("Tobi")).resolves.toBeVisible();
    await expect(canvas.findByText("Lune")).resolves.toBeVisible();
    await expect(canvas.findByText("Pim")).resolves.toBeVisible();
  },
};
