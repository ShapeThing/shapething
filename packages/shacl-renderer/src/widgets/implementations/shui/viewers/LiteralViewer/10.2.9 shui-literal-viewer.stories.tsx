import type { StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment } from "@/environment.ts";

type Story = StoryObj<ShaclRendererProps>;

export default {
  title: "Specifications/SHACL UI 1.2/10. Built-in Widgets/10.2 Viewers/10.2.9 shui:LiteralViewer",
  component: ShaclRenderer,
  args: minimalEnvironment,
};

export const shuiLiteralViewer: Story = {
  name: "Lexical form of a plain literal value",
  args: { ...argsByTestFile("10.2.9 shui-literal-viewer.ttl", import.meta.url), mode: "view" },
};

// true and false are English words, so a boolean is shown in the interface language.
export const shuiLiteralViewerBoolean: Story = {
  name: "A boolean in the interface language",
  args: {
    ...argsByTestFile("10.2.9 shui-literal-viewer-boolean.ttl", import.meta.url),
    mode: "view",
    interfaceLanguage: "nl-NL",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.findByText("ja")).resolves.toBeVisible();
    await expect(canvas.findByText("nee")).resolves.toBeVisible();
  },
};
