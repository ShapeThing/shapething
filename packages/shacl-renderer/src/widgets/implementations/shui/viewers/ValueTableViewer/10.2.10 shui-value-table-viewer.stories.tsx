import type { StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment } from "@/environment.ts";

type Story = StoryObj<ShaclRendererProps>;

export default {
  title:
    "Specifications/SHACL UI 1.2/10. Built-in Widgets/10.2 Viewers/10.2.10 shui:ValueTableViewer",
  component: ShaclRenderer,
  args: minimalEnvironment,
};

export const shuiValueTableViewer: Story = {
  name: "Multi-viewer rendering all values as an HTML table",
  args: { ...argsByTestFile("10.2.10 shui-value-table-viewer.ttl", import.meta.url), mode: "view" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const table = await canvas.findByRole("table", {}, { timeout: 5000 });
    expect(within(table).getByRole("columnheader", { name: "alt labels" })).toBeVisible();
    // A row per value of the property, each cell through its own viewer.
    expect(within(table).getAllByRole("row")).toHaveLength(3);
    await within(table).findByText("Canine");
    expect(within(table).getByText("Feline")).toBeVisible();
  },
};
