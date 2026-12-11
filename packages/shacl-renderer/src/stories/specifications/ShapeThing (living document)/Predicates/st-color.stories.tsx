import type { StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment } from "@/environment.ts";

type Story = StoryObj<ShaclRendererProps>;

// st:color is the color of a property group, as a node with st:hue, st:saturation and
// st:lightness. st:VerticalTabbedPropertyGroup shows it as a swatch on the group's tab.
export default {
  title: "Specifications/ShapeThing (living document)/Predicates/st:color",
  component: ShaclRenderer,
  args: minimalEnvironment,
};

export const stColor: Story = {
  name: "A group's color as a swatch on its tab",
  args: argsByTestFile("st-color.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const tablist = await within(canvasElement).findByRole("tablist", {}, { timeout: 5000 });
    const garden = within(tablist).getByRole("tab", { name: /Garden/ });
    const shed = within(tablist).getByRole("tab", { name: /Shed/ });

    const swatch = garden.querySelector(".st-vertical-tabbed-group-nav__color-swatch");
    expect(swatch).toHaveStyle({ backgroundColor: "rgb(0, 128, 0)" });
    expect(shed.querySelector(".st-vertical-tabbed-group-nav__color-swatch")).toBeNull();
  },
};
