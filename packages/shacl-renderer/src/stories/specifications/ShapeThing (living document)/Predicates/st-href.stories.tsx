import type { StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";

type Story = StoryObj<ShaclRendererProps>;

// st:href makes a property's values a link to the href found on the focus node, via the given
// predicate.
export default {
  title: "Specifications/ShapeThing (living document)/Predicates/st:href",
  component: ShaclRenderer,
};

export const stHref: Story = {
  name: "Values link to the href of their resource",
  args: { ...argsByTestFile("st-href.ttl", import.meta.url), mode: "view" } as ShaclRendererProps,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const name = await canvas.findByRole("link", { name: "Alice" });
    await expect(name).toHaveAttribute("href", "/people/alice");

    // The value's own link (shui:LabelViewer's) is left out inside the st:href link: one link,
    // to the href, around Bob's name.
    const bob = await canvas.findByRole("link", { name: "Bob" });
    await expect(bob).toHaveAttribute("href", "/people/alice");
    await expect(bob.querySelector("a")).toBeNull();
  },
};
