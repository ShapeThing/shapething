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
  title: "Specifications/SHACL node expressions 1.2/7. Basic Node Expressions",
  component: ShaclRenderer,
  args: { ...minimalEnvironment, mode: "view" },
};

export const VarExpressions: Story = {
  name: "7.2 Var Expressions",
  args: argsByTestFile("7.2 var-expressions.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.findByText("Crumb & Co")).resolves.toBeVisible();
  },
};

export const ListExpressions: Story = {
  name: "7.3 List Expressions",
  args: argsByTestFile("7.3 list-expressions.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.findByText("Tuesday")).resolves.toBeVisible();
    await expect(canvas.findByText("Saturday")).resolves.toBeVisible();
  },
};

export const PathValuesExpressions: Story = {
  name: "7.4 Path Values Expressions",
  args: argsByTestFile("7.4 path-values-expressions.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.findByText("Sourdough")).resolves.toBeVisible();
    await expect(canvas.findByText("Croissants")).resolves.toBeVisible();
    await expect(canvas.findByText("52")).resolves.toBeVisible();
  },
};

export const ExistsExpressions: Story = {
  name: "7.5 Exists Expressions",
  args: argsByTestFile("7.5 exists-expressions.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.findByText("true")).resolves.toBeVisible();
  },
};

export const IfExpressions: Story = {
  name: "7.6 If Expressions",
  args: argsByTestFile("7.6 if-expressions.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.findByText("Taking orders")).resolves.toBeVisible();
    await expect(canvas.findByText("No apprentices")).resolves.toBeVisible();
    expect(canvas.queryByText("No orders yet")).toBeNull();
    expect(canvas.queryByText("Training apprentices")).toBeNull();
  },
};
