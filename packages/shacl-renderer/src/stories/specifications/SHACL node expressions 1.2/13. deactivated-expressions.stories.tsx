import type { StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment } from "@/environment.ts";

type Story = StoryObj<ShaclRendererProps>;

// SHACL 1.2 Node Expressions (https://w3c.github.io/data-shapes/shacl12-node-expr/) as the value of
// sh:deactivated: a shape is deactivated while its expression gives true for the focus node. Not
// a heading of the draft, unlike the other files here - it shows where else the renderer evaluates
// node expressions. Edit mode, since the point is that the form follows the data as it is edited
// (see resolution/deactivation.ts and outputs/render/hooks/useDeactivatedShapes.tsx). For a
// condition on the interface language instead, see Showcases/Name order.
export default {
  title: "Specifications/SHACL node expressions 1.2/13. Deactivated Expressions",
  component: ShaclRenderer,
  args: minimalEnvironment,
};

function fieldLabels(canvasElement: HTMLElement): string[] {
  return Array.from(canvasElement.querySelectorAll<HTMLElement>(".st-form-element__label")).map(
    (label) => (label.textContent ?? "").replace(/\*$/, "").trim(),
  );
}

export const DeactivatedByData: Story = {
  name: "13.1 Deactivated by the data",
  args: argsByTestFile("13.1 deactivated-by-data.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(fieldLabels(canvasElement)).toContain("Date of birth"));
    await userEvent.click(await canvas.findByRole("checkbox"));
    await waitFor(() => expect(fieldLabels(canvasElement)).not.toContain("Date of birth"));
    await userEvent.click(await canvas.findByRole("checkbox"));
    await waitFor(() => expect(fieldLabels(canvasElement)).toContain("Date of birth"));
  },
};
