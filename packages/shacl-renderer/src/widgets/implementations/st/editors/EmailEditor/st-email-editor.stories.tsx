import type { StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment } from "@/environment.ts";

type Story = StoryObj<ShaclRendererProps>;

// st:EmailEditor is a ShapeThing-original editor - not part of the SHACL 1.2 Core spec or the shui:
// extension proposal, so it lives in its own stories folder, colocated with its implementation.
export default {
  title: "Specifications/ShapeThing (living document)/Editors/st:EmailEditor",
  component: ShaclRenderer,
  args: minimalEnvironment,
};

export const stEmailEditor: Story = {
  name: "An address stored as a mailto: link, and one stored as text",
  args: argsByTestFile("st-email-editor.ttl", import.meta.url),
};

export const stEmailEditorEdit: Story = {
  name: "Typing a plain address keeps the link a mailto: link",
  args: argsByTestFile("st-email-editor.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const input = await waitFor(() => {
      const element = canvasElement.querySelector<HTMLInputElement>("input[type=email]");
      if (!element) throw new Error("Could not find the email input");
      return element;
    });
    expect(input.value).toBe("robin@lantern-press.example");

    await userEvent.clear(input);
    await userEvent.type(input, "noor@lantern-press.example");
    await userEvent.tab();

    // The property's sh:pattern asks for mailto:, so no message means it was stored with it.
    await waitFor(() => expect(input.value).toBe("noor@lantern-press.example"));
    await expect(canvasElement.querySelector(".st-validation-message")).toBeNull();
  },
};
