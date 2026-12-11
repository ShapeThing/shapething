import type { StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment } from "@/environment.ts";

type Story = StoryObj<ShaclRendererProps>;

// st:hue is the hue of an HSL color, in degrees from 0 to 360. With st:saturation and st:lightness
// it is how st:ColorEditor writes a color, and how st:ColorViewer and st:color read one.
export default {
  title: "Specifications/ShapeThing (living document)/Predicates/st:hue",
  component: ShaclRenderer,
  args: { ...minimalEnvironment, mode: "view" },
};

// The colors st:ColorViewer shows, as their hex text, sorted.
const colorsOf = (canvasElement: HTMLElement) =>
  [...canvasElement.querySelectorAll(".st-color-viewer__hex")].map((hex) => hex.textContent).sort();

export const stHue: Story = {
  name: "Hue 0, 120 and 240: red, green and blue",
  args: argsByTestFile("st-hue.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(colorsOf(canvasElement)).toEqual(["#0000ff", "#00ff00", "#ff0000"]));
  },
};
