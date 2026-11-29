import type { StoryObj } from "@storybook/react-vite";
import { expect, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";

type Story = StoryObj<ShaclRendererProps>;

// st:cssClass puts class names of the shape's own on a property's or a group's element.
export default {
  title: "Specifications/ShapeThing (living document)/Predicates/st:cssClass",
  component: ShaclRenderer,
};

export const stCssClass: Story = {
  name: "The shape's classes are on the property and group elements",
  args: {
    ...argsByTestFile("st-css-class.ttl", import.meta.url),
    mode: "view",
  } as ShaclRendererProps,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const name = await canvas.findByText("Alice");
    await expect(name.closest(".st-form-element")).toHaveClass("name");

    await waitFor(() =>
      expect(canvasElement.querySelector(".st-property-group")).toHaveClass("details", "card"),
    );
  },
};
