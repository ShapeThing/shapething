import type { StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";

type Story = StoryObj<ShaclRendererProps>;

// Environment.calendarOptions: calendar mode and st:CalendarViewer only. Options handed to
// FullCalendar as they are (https://fullcalendar.io/docs), over the renderer's own - here
// { weekends: false } leaves Saturday and Sunday out. The events, the toolbar and how an event
// shows stay the renderer's.
export default {
  title: "Environment/calendarOptions",
  component: ShaclRenderer,
  parameters: { maxWidth: false },
};

export const calendarOptions: Story = {
  name: "FullCalendar options: no weekends",
  args: {
    ...argsByTestFile("calendar-events.ttl", import.meta.url),
    mode: "calendar",
    calendarDate: "2026-04-01",
    calendarOptions: { weekends: false },
  } as ShaclRendererProps,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("link", { name: /Composting workshop/ }, { timeout: 5000 });
    // "Sowing day" (a Saturday) and "Open Sunday" fall in the weekend, which isn't shown.
    expect(canvas.queryByRole("link", { name: /Sowing day/ })).toBeNull();
    expect(canvas.queryByRole("link", { name: /Open Sunday/ })).toBeNull();
  },
};

export const fillsItsContainer: Story = {
  name: 'FullCalendar options: { height: "100%" } fills a container of a given height',
  args: {
    ...argsByTestFile("calendar-events.ttl", import.meta.url),
    mode: "calendar",
    calendarDate: "2026-04-01",
    calendarOptions: { height: "100%" },
  } as ShaclRendererProps,
  decorators: [
    (Story) => (
      <div data-testid="container" style={{ height: 700 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("link", { name: /Composting workshop/ }, { timeout: 5000 });
    const container = canvas.getByTestId("container").getBoundingClientRect();
    const calendar = canvasElement.querySelector(".st-calendar")!;
    // The whole month, toolbar included, inside the container: nothing sticks out to scroll to.
    for (const part of calendar.querySelectorAll("*")) {
      expect(part.getBoundingClientRect().bottom).toBeLessThanOrEqual(container.bottom + 1);
    }
  },
};
