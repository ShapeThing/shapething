import type { StoryObj } from "@storybook/react-vite";
import { expect, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment } from "@/environment.ts";

type Story = StoryObj<ShaclRendererProps>;

// st:groupTemplate on a property shape with st:groupBy: how the text a value is grouped by is
// composed, in the syntax of st:mergeTemplate (see structure/groupByValues.ts).
export default {
  title: "Specifications/ShapeThing (living document)/Predicates/st:groupTemplate",
  component: ShaclRenderer,
  args: { ...minimalEnvironment, mode: "view" },
};

const groupsOf = (canvasElement: HTMLElement) =>
  [...canvasElement.querySelectorAll<HTMLElement>(".st-value-group")].map((group) => ({
    key: group.querySelector(".st-value-group__label")?.textContent ?? "",
    items: within(group)
      .getAllByRole("link")
      .map((link) => link.textContent),
  }));

export const stGroupTemplate: Story = {
  name: "Dates grouped by their year, in date order",
  args: argsByTestFile("st-group-template.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(groupsOf(canvasElement)).toEqual([
        { key: "2024", items: ["Spring concert", "Harbour festival"] },
        { key: "2025", items: ["Winter gala"] },
      ]),
    );
  },
};
