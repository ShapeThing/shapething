import type { StoryObj } from "@storybook/react-vite";
import { expect, userEvent, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";

type Story = StoryObj<ShaclRendererProps>;

// Calendar mode over a made-up address book (birthday-calendar.ttl). The birth date repeats every
// year (st:recurrence st:Yearly), so each contact shows on their birthday with the age they turn -
// a birthday without a year (xsd:gMonthDay) shows without one, and 29 February shows on 28
// February in a year without it. Each contact shows with their photo or the class-wide cake icon,
// colored by their group; the agenda view also lists the group itself.
export default {
  title: "Showcases/Birthday calendar",
  component: ShaclRenderer,
  parameters: { maxWidth: false },
};

const args = {
  ...argsByTestFile("birthday-calendar.ttl", import.meta.url),
  mode: "calendar",
  calendarDate: "2026-05-01",
} as ShaclRendererProps;

// Fluent wraps the age in Unicode isolation marks.
const withoutIsolation = (text: string | null) => text?.replace(/[⁨⁩]/g, "");

export const birthdayCalendar: Story = {
  name: "Every contact on their birthday, with the age they turn",
  args,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const clara = await canvas.findByRole("link", { name: /Clara de Vries/ }, { timeout: 5000 });
    expect(clara).toHaveAttribute("href", "http://example.org/clara");
    const age = within(clara).getByText("36");
    expect(withoutIsolation(age.getAttribute("title"))).toBe("Turns 36");

    // A photo (shui:DepictionRole) where there is one, else the cake (shui:IconRole's default).
    expect(clara.querySelector("img")?.getAttribute("src")).toContain(
      "birthday-calendar-clara.svg",
    );
    const cor = canvas.getByRole("link", { name: /Cor Bakker/ });
    expect(cor.querySelector("img")?.getAttribute("src")).toContain("birthday-calendar-cake.svg");
    // No year, no age.
    expect(cor.querySelector(".st-calendar__event-age")).toBeNull();

    // The renderer's own toolbar.
    expect(canvas.getByRole("heading", { name: "May 2026" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Next" }));
    await canvas.findByRole("heading", { name: "June 2026" });
    expect(await canvas.findByRole("link", { name: /Emma Smit/ })).toBeVisible();
  },
};

export const agenda: Story = {
  name: "The agenda view, with each contact's group",
  args: { ...args, calendarView: "agenda" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const dewi = await canvas.findByRole("link", { name: /Dewi Visser/ }, { timeout: 5000 });
    // The group, next to the contact's link: a chip links to the group itself.
    const event = dewi.closest(".st-calendar__event") as HTMLElement;
    expect(within(event).getByText("Family")).toBeVisible();
    expect(canvas.getByRole("button", { name: "Agenda" })).toHaveAttribute("aria-pressed", "true");
  },
};
