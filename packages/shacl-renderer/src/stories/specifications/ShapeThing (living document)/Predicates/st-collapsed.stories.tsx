import type { StoryObj } from "@storybook/react-vite";
import { expect, userEvent, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment } from "@/environment.ts";

type Story = StoryObj<ShaclRendererProps>;

// st:collapsed true on a property group makes it start collapsed. Only a group widget that can
// collapse reads it (st:CollapsiblePropertyGroup); the viewer can still open the group.
export default {
  title: "Specifications/ShapeThing (living document)/Predicates/st:collapsed",
  component: ShaclRenderer,
  args: minimalEnvironment,
};

export const stCollapsed: Story = {
  name: "The collapsed group starts closed, and opens on its summary",
  args: argsByTestFile("st-collapsed.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const name = (await canvas.findByText("Name", {}, { timeout: 5000 })).closest("details");
    const addressSummary = await canvas.findByText("Address");
    const address = addressSummary.closest("details");

    expect(name).toHaveAttribute("open");
    expect(address).not.toHaveAttribute("open");
    expect(within(address as HTMLElement).queryByDisplayValue("Wilgenlaan 4")).not.toBeVisible();

    await userEvent.click(addressSummary);
    expect(address).toHaveAttribute("open");
    await expect(
      within(address as HTMLElement).findByDisplayValue("Wilgenlaan 4"),
    ).resolves.toBeVisible();
  },
};
