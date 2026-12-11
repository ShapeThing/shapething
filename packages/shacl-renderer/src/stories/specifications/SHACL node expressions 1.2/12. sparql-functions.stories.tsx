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
export default {
  title: "Specifications/SHACL node expressions 1.2/12. SPARQL Functions",
  component: ShaclRenderer,
  args: { ...minimalEnvironment, mode: "view" },
};

export const SparqlFunctions: Story = {
  name: "12 SPARQL Functions",
  args: argsByTestFile("12 sparql-functions.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.findByText("CRUMB & CO since 2011")).resolves.toBeVisible();
    await expect(canvas.findByText("50")).resolves.toBeVisible();
  },
};
