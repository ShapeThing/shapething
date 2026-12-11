import type { StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment } from "@/environment.ts";

type Story = StoryObj<ShaclRendererProps>;

// st:durationPattern chooses which units st:DurationEditor shows, and in which order, as a string
// of the tokens {dd}, {hh}, {mm}, {ss} and {fff}. The default is "{dd}{hh}{mm}{ss}{fff}".
export default {
  title: "Specifications/ShapeThing (living document)/Predicates/st:durationPattern",
  component: ShaclRenderer,
  args: minimalEnvironment,
};

// The units one st:DurationEditor shows, in order, with their values.
const unitsOf = (editor: Element) =>
  [...editor.querySelectorAll<HTMLInputElement>(".duration-control-unit-input")].map((input) => [
    ["day", "hour", "minute", "second", "millisecond"].find((unit) =>
      input.classList.contains(unit),
    ),
    input.value,
  ]);

export const stDurationPattern: Story = {
  name: "Hours and minutes only, next to the default units",
  args: argsByTestFile("st-duration-pattern.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const editors = await waitFor(() => {
      const found = canvasElement.querySelectorAll(".st-duration-editor");
      expect(found).toHaveLength(2);
      return found;
    });

    expect(unitsOf(editors[0])).toEqual([
      ["hour", "01"],
      ["minute", "30"],
    ]);
    expect(unitsOf(editors[1]).map(([unit]) => unit)).toEqual([
      "day",
      "hour",
      "minute",
      "second",
      "millisecond",
    ]);
  },
};
