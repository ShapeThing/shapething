import type { StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";

type Story = StoryObj<ShaclRendererProps>;

// Environment.calendarViews: calendar mode and st:CalendarViewer only. The views the toolbar
// switches between, in order - ["month", "week", "agenda"] by default. With one view there is
// nothing to switch, so the switch is left out.
export default {
  title: "Environment/calendarViews",
  component: ShaclRenderer,
  parameters: { maxWidth: false },
};

const args = {
  ...argsByTestFile("calendar-events.ttl", import.meta.url),
  mode: "calendar",
  calendarDate: "2026-04-06",
} as ShaclRendererProps;

export const monthOnly: Story = {
  name: "Only the month: no switch",
  args: { ...args, calendarViews: ["month"] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("heading", { name: "April 2026" }, { timeout: 5000 });
    expect(canvas.queryByRole("button", { name: "Week" })).toBeNull();
    expect(canvas.queryByRole("button", { name: "Month" })).toBeNull();
  },
};

export const dayAndAgenda: Story = {
  name: "A day and the agenda, opening in the first",
  args: { ...args, calendarViews: ["day", "agenda"] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const day = await canvas.findByRole("button", { name: "Day" }, { timeout: 5000 });
    expect(day).toHaveAttribute("aria-pressed", "true");
    expect(canvas.getByRole("button", { name: "Agenda" })).toBeVisible();
    expect(canvas.queryByRole("button", { name: "Month" })).toBeNull();
  },
};
