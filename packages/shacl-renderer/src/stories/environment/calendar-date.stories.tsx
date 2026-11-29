import type { StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";

type Story = StoryObj<ShaclRendererProps>;

// Environment.calendarDate: calendar mode and st:CalendarViewer only. The day the calendar opens
// on, as YYYY-MM-DD - today when it is left out.
export default {
  title: "Environment/calendarDate",
  component: ShaclRenderer,
  parameters: { maxWidth: false },
};

export const calendarDate: Story = {
  name: "Opens on the month of the given day",
  args: {
    ...argsByTestFile("calendar-events.ttl", import.meta.url),
    mode: "calendar",
    calendarDate: "2026-04-15",
  } as ShaclRendererProps,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("heading", { name: "April 2026" }, { timeout: 5000 });
    // A multi-day event, its end date included.
    expect(await canvas.findByRole("link", { name: /Seedling market/ })).toBeVisible();
  },
};
