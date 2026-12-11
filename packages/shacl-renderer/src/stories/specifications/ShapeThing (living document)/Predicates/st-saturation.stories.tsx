import type { StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment } from "@/environment.ts";

type Story = StoryObj<ShaclRendererProps>;

// st:saturation is the saturation of an HSL color, as a percentage from 0 to 100. With st:hue and
// st:lightness it is how st:ColorEditor writes a color, and how st:ColorViewer and st:color read
// one.
export default {
  title: "Specifications/ShapeThing (living document)/Predicates/st:saturation",
  component: ShaclRenderer,
  args: { ...minimalEnvironment, mode: "view" },
};

// The colors st:ColorViewer shows, as their hex text, sorted.
const colorsOf = (canvasElement: HTMLElement) =>
  [...canvasElement.querySelectorAll(".st-color-viewer__hex")].map((hex) => hex.textContent).sort();

export const stSaturation: Story = {
  name: "Saturation 100, 50 and 0: from bright red to gray",
  args: argsByTestFile("st-saturation.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(colorsOf(canvasElement)).toEqual(["#808080", "#bf4040", "#ff0000"]));
  },
};
