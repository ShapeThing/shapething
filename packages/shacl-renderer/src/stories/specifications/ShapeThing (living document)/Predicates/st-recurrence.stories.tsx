import type { StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";

type Story = StoryObj<ShaclRendererProps>;

// st:recurrence st:Yearly on an st:StartDateRole property shape repeats the date every year on its
// day and month - birthday mode: each person on their birthday, with the age they turn when the
// date has a year. February 2027 has no 29th, so Lotte's birthday shows on the 28th.
export default {
  title: "Specifications/ShapeThing (living document)/Predicates/st:recurrence",
  component: ShaclRenderer,
  parameters: { maxWidth: false },
};

export const stRecurrence: Story = {
  name: "Birthdays every year, with the age, 29 February on the 28th",
  args: {
    ...argsByTestFile("st-recurrence.ttl", import.meta.url),
    mode: "calendar",
    calendarDate: "2027-02-01",
    calendarView: "agenda",
  } as ShaclRendererProps,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const jaap = await canvas.findByRole("link", { name: /Jaap Kok/ }, { timeout: 5000 });
    expect(within(jaap).getByText("55")).toBeVisible();
    // Without a year, without an age.
    const sanne = canvas.getByRole("link", { name: /Sanne Schippers/ });
    expect(sanne.querySelector(".st-calendar__event-age")).toBeNull();
    // On the 28th, turning 23.
    const lotte = canvas.getByRole("link", { name: /Lotte Brink/ });
    expect(within(lotte).getByText("23")).toBeVisible();
    const day = lotte.closest('[role="listitem"][aria-label]');
    expect(day?.getAttribute("aria-label")).toBe("28 February 2027");
  },
};
