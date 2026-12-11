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
// 8.5 Filter Shape Expressions needs SHACL validation, which isn't compiled to SPARQL yet.
export default {
  title: "Specifications/SHACL node expressions 1.2/8. List Operator Expressions",
  component: ShaclRenderer,
  args: { ...minimalEnvironment, mode: "view" },
};

export const DistinctExpressions: Story = {
  name: "8.1 Distinct Expressions",
  args: argsByTestFile("8.1 distinct-expressions.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.findByText("3")).resolves.toBeVisible();
    await expect(canvas.findByText("2")).resolves.toBeVisible();
  },
};

export const IntersectionExpressions: Story = {
  name: "8.2 Intersection Expressions",
  args: argsByTestFile("8.2 intersection-expressions.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.findByText("Mira")).resolves.toBeVisible();
    await expect(canvas.findByText("Lune")).resolves.toBeVisible();
    expect(canvas.queryByText("Pim")).toBeNull();
    expect(canvas.queryByText("Tobi")).toBeNull();
  },
};

export const ConcatExpressions: Story = {
  name: "8.3 Concat Expressions",
  args: argsByTestFile("8.3 concat-expressions.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.findByText("Ada")).resolves.toBeVisible();
    await expect(canvas.findByText("Mira")).resolves.toBeVisible();
    await expect(canvas.findByText("Tobi")).resolves.toBeVisible();
    await expect(canvas.findByText("Lune")).resolves.toBeVisible();
  },
};

export const RemoveExpressions: Story = {
  name: "8.4 Remove Expressions",
  args: argsByTestFile("8.4 remove-expressions.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.findByText("Tobi")).resolves.toBeVisible();
    await expect(canvas.findByText("Lune")).resolves.toBeVisible();
    expect(canvas.queryByText("Mira")).toBeNull();
  },
};

export const LimitExpressions: Story = {
  name: "8.6 Limit Expressions",
  args: argsByTestFile("8.6 limit-expressions.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.findByText("Tobi")).resolves.toBeVisible();
    expect(canvas.queryByText("Mira")).toBeNull();
    expect(canvas.queryByText("Lune")).toBeNull();
  },
};

export const OffsetExpressions: Story = {
  name: "8.7 Offset Expressions",
  args: argsByTestFile("8.7 offset-expressions.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.findByText("Mira")).resolves.toBeVisible();
    await expect(canvas.findByText("Lune")).resolves.toBeVisible();
    expect(canvas.queryByText("Tobi")).toBeNull();
  },
};

export const OrderByExpressions: Story = {
  name: "8.8 OrderBy Expressions",
  args: argsByTestFile("8.8 order-by-expressions.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.findByText("Lune")).resolves.toBeVisible();
    expect(canvas.queryByText("Mira")).toBeNull();
    expect(canvas.queryByText("Tobi")).toBeNull();
  },
};
