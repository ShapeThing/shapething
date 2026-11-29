import type { StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment } from "@/environment.ts";

type Story = StoryObj<ShaclRendererProps>;

// st:CalendarViewer shows every value of a property as events in one calendar - the property-level
// counterpart of calendar mode. When each value takes place comes from the st:StartDateRole (and
// st:EndDateRole) of the values' own node shape; here the family members' birthdays, every year
// (st:recurrence st:Yearly).
export default {
  title: "Specifications/ShapeThing (living document)/Viewers/st:CalendarViewer",
  component: ShaclRenderer,
  args: minimalEnvironment,
  parameters: { maxWidth: false },
};

export const stCalendarViewer: Story = {
  name: "A family's birthdays in one calendar",
  args: {
    ...argsByTestFile("st-calendar-viewer.ttl", import.meta.url),
    mode: "view",
    calendarDate: "2026-10-01",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const pieter = await canvas.findByRole("link", { name: /Pieter/ }, { timeout: 5000 });
    expect(within(pieter).getByText("47")).toBeVisible();
    expect(canvas.getByRole("link", { name: /Ilse/ })).toBeVisible();
    // December's birthday isn't in October.
    expect(canvas.queryByRole("link", { name: /Ruben/ })).toBeNull();
  },
};
