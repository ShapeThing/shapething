import type { StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";

type Story = StoryObj<ShaclRendererProps>;

// Environment.calendarView: calendar mode and st:CalendarViewer only. The view the calendar opens
// in: "month" (the default), "week" or "day" with times, or "agenda", a list of the month's
// events. The toolbar still switches between them.
export default {
  title: "Environment/calendarView",
  component: ShaclRenderer,
  parameters: { maxWidth: false },
};

const args = {
  ...argsByTestFile("calendar-events.ttl", import.meta.url),
  mode: "calendar",
  calendarDate: "2026-04-06",
} as ShaclRendererProps;

export const week: Story = {
  name: '"week": the week with its times',
  args: { ...args, calendarView: "week" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("link", { name: /Composting workshop/ }, { timeout: 5000 });
    expect(canvas.getByRole("button", { name: "Week" })).toHaveAttribute("aria-pressed", "true");
    // Another week's event isn't shown.
    expect(canvas.queryByRole("link", { name: /Seedling market/ })).toBeNull();
  },
};

export const agenda: Story = {
  name: '"agenda": the events of the month, as a list',
  args: { ...args, calendarView: "agenda" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The three-day market is listed on each of its days.
    const market = await canvas.findAllByRole(
      "link",
      { name: /Seedling market/ },
      { timeout: 5000 },
    );
    expect(market).toHaveLength(3);
    expect(canvas.getByRole("link", { name: /Sowing day/ })).toBeVisible();
    expect(canvas.getByRole("button", { name: "Agenda" })).toHaveAttribute("aria-pressed", "true");
  },
};
