import type { StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";

type Story = StoryObj<ShaclRendererProps>;

// st:StartDateRole is a ShapeThing-original shui:propertyRole value: it marks the property that
// says when a resource takes place, so calendar mode and st:CalendarViewer can place it in the
// calendar - a whole day for an xsd:date, at its time for an xsd:dateTime.
export default {
  title: "Specifications/ShapeThing (living document)/Predicates/st:StartDateRole",
  component: ShaclRenderer,
  parameters: { maxWidth: false },
};

export const stStartDateRole: Story = {
  name: "Every event on its start date",
  args: {
    ...argsByTestFile("st-start-date-role.ttl", import.meta.url),
    mode: "calendar",
    calendarDate: "2026-09-01",
  } as ShaclRendererProps,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("link", { name: /Autumn concert/ }, { timeout: 5000 });
    expect(canvas.getByRole("link", { name: /Rehearsal/ })).toBeVisible();
  },
};
