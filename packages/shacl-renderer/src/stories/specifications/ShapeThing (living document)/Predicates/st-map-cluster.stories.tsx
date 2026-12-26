import type { StoryObj } from "@storybook/react-vite";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment } from "@/environment.ts";

type Story = StoryObj<ShaclRendererProps>;

// st:mapCluster on a st:MapViewer property shape: points with the same shui:ClassificationRole value
// that are close together are one marker with their number, which zooms in on them.
export default {
  title: "Specifications/ShapeThing (living document)/Predicates/st:mapCluster",
  component: ShaclRenderer,
  args: minimalEnvironment,
};

export const stMapCluster: Story = {
  name: "st:mapCluster shows close museums as one marker, apart from the parks",
  args: { ...argsByTestFile("st-map-cluster.ttl", import.meta.url), mode: "view" },
};
