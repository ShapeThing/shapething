import type { StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment, type SubmitResult } from "@/environment.ts";
import { ed } from "@/helpers/namespaces.ts";

type Story = StoryObj<ShaclRendererProps>;

// Editor.js shows its blocks before it is ready: it only starts reporting changes in an idle
// callback, which a busy page can hold back for up to 2 seconds. Text typed in between must not
// get lost.
export default {
  title: "Tests/Interaction/Editor.js early edit",
  component: ShaclRenderer,
  args: minimalEnvironment,
};

let submitResult: SubmitResult | undefined;

export const earlyEdit: Story = {
  name: "Text typed before Editor.js is ready is submitted",
  args: {
    ...argsByTestFile(
      "../../../widgets/implementations/st/editors/EditorJsEditor/st-editor-js-editor.ttl",
      import.meta.url,
    ),
    onSubmit: (result) => {
      submitResult = result;
    },
  },
  // Stands in for a busy page: every idle callback comes late.
  beforeEach: () => {
    submitResult = undefined;
    const original = window.requestIdleCallback;
    window.requestIdleCallback = (callback) =>
      window.setTimeout(() => callback({ didTimeout: true, timeRemaining: () => 0 }), 1500);
    return () => {
      window.requestIdleCallback = original;
    };
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const paragraph = await canvas.findByText("Lorem ipsum dolor sit amet.", {}, { timeout: 5000 });
    await userEvent.click(paragraph);
    await userEvent.keyboard("{End} Edited.");

    const submitButton = await canvas.findByRole("button", { name: "Update" });
    await waitFor(
      async () => {
        submitResult = undefined as SubmitResult | undefined;
        await userEvent.click(submitButton);
        if (!submitResult) throw new Error("onSubmit has not fired yet");
        const texts = submitResult.dataGraph
          .getQuads(null, ed("text"))
          .map((quad) => quad.object.value);
        expect(texts).toContain("Lorem ipsum dolor sit amet. Edited.");
      },
      { timeout: 5000 },
    );
  },
};
