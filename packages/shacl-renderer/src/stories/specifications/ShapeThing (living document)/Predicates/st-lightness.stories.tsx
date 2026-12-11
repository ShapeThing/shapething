import type { StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment } from "@/environment.ts";

type Story = StoryObj<ShaclRendererProps>;

// st:lightness is the lightness of an HSL color, as a percentage from 0 to 100. With st:hue and
// st:saturation it is how st:ColorEditor writes a color, and how st:ColorViewer and st:color read
// one.
export default {
  title: "Specifications/ShapeThing (living document)/Predicates/st:lightness",
  component: ShaclRenderer,
  args: { ...minimalEnvironment, mode: "view" },
};

// The colors st:ColorViewer shows, as their hex text, sorted.
const colorsOf = (canvasElement: HTMLElement) =>
  [...canvasElement.querySelectorAll(".st-color-viewer__hex")].map((hex) => hex.textContent).sort();

export const stLightness: Story = {
  name: "Lightness 0, 25, 50 and 100: from black to white",
  args: argsByTestFile("st-lightness.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(colorsOf(canvasElement)).toEqual(["#000000", "#800000", "#ff0000", "#ffffff"]),
    );
  },
};
