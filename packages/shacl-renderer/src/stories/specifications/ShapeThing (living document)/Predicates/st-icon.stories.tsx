import type { StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment } from "@/environment.ts";

type Story = StoryObj<ShaclRendererProps>;

// st:icon is the icon of a property group, as an Iconify icon name typed <https://iconify.design>
// (for example "mdi:home") or as an image URL. st:VerticalTabbedPropertyGroup shows it on the
// group's tab.
export default {
  title: "Specifications/ShapeThing (living document)/Predicates/st:icon",
  component: ShaclRenderer,
  args: minimalEnvironment,
};

export const stIcon: Story = {
  name: "An Iconify icon and an image as the icons of two tabs",
  args: argsByTestFile("st-icon.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const tablist = await within(canvasElement).findByRole("tablist", {}, { timeout: 5000 });
    const contact = within(tablist).getByRole("tab", { name: /Contact/ });
    const hobbies = within(tablist).getByRole("tab", { name: /Hobbies/ });

    // An image URL is shown as an image.
    const image = hobbies.querySelector("img");
    expect(image).toHaveAttribute("src", expect.stringMatching(/^data:image\/svg\+xml,/));

    // An Iconify name is drawn by Iconify instead, not shown as an image. Its drawing is loaded
    // from api.iconify.design, so the drawing itself isn't asserted here (the same as the
    // st:IconifyEditor and st:VerticalTabbedPropertyGroup stories).
    expect(contact.querySelector("img")).toBeNull();
  },
};
