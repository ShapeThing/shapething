import type { StoryObj } from "@storybook/react-vite";
import { within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";

type Story = StoryObj<ShaclRendererProps>;

// st:EndDateRole marks the property that says when a resource with an st:StartDateRole ends. An
// end date (xsd:date) is the last day the resource takes place, so it is included: the singing
// weekend below runs from Friday up to and including Sunday.
export default {
  title: "Specifications/ShapeThing (living document)/Predicates/st:EndDateRole",
  component: ShaclRenderer,
  parameters: { maxWidth: false },
};

export const stEndDateRole: Story = {
  name: "An event over several days, its end date included",
  args: {
    ...argsByTestFile("st-start-date-role.ttl", import.meta.url),
    mode: "calendar",
    calendarDate: "2026-09-14",
    calendarView: "week",
  } as ShaclRendererProps,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("link", { name: /Singing weekend/ }, { timeout: 5000 });
  },
};
