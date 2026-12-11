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
  title: "Specifications/SHACL node expressions 1.2/10. Aggregation Expressions",
  component: ShaclRenderer,
  args: { ...minimalEnvironment, mode: "view" },
};

export const CountExpressions: Story = {
  name: "10.1 Count Expressions",
  args: argsByTestFile("10.1 count-expressions.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.findByText("3")).resolves.toBeVisible();
  },
};

export const MinExpressions: Story = {
  name: "10.2 Min Expressions",
  args: argsByTestFile("10.2 min-expressions.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.findByText("19")).resolves.toBeVisible();
  },
};

export const MaxExpressions: Story = {
  name: "10.3 Max Expressions",
  args: argsByTestFile("10.3 max-expressions.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.findByText("41")).resolves.toBeVisible();
  },
};

export const SumExpressions: Story = {
  name: "10.4 Sum Expressions",
  args: argsByTestFile("10.4 sum-expressions.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.findByText("42")).resolves.toBeVisible();
  },
};
