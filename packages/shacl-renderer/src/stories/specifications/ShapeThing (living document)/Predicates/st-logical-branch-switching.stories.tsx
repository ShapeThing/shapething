import type { StoryObj } from "@storybook/react-vite";
import { expect, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment } from "@/environment.ts";

type Story = StoryObj<ShaclRendererProps>;

// st:logicalBranchSwitching on a property shape (or the sh:memberShape of a list's items) whose
// values are constrained by sh:or or sh:xone: true shows a switcher in edit mode to pick which
// branch a value follows, false never does. It overrides the renderer's
// enableLogicalBranchSwitching setting for this one field.
export default {
  title: "Specifications/ShapeThing (living document)/Predicates/st:logicalBranchSwitching",
  component: ShaclRenderer,
  args: minimalEnvironment,
};

const args = argsByTestFile("st-logical-branch-switching.ttl", import.meta.url);

// Focuses the field showing `value` and tells whether its fly-out has the branch switcher.
async function hasSwitcher(canvasElement: HTMLElement, value: string): Promise<boolean> {
  const input = await within(canvasElement).findByDisplayValue(value, {}, { timeout: 5000 });
  input.focus();
  const field = input.closest(".st-form-element") as HTMLElement;
  await waitFor(() => expect(field.querySelector(".st-property-object__fly-out")).not.toBeNull());
  return field.querySelector(".st-logical-constraint-switcher") !== null;
}

export const stLogicalBranchSwitchingSettingOff: Story = {
  name: "Setting off: true still shows the switcher",
  args: { ...args, enableLogicalBranchSwitching: false } as ShaclRendererProps,
  play: async ({ canvasElement }) => {
    await expect(hasSwitcher(canvasElement, "Pip")).resolves.toBe(true);
    await expect(hasSwitcher(canvasElement, "Slow and steady")).resolves.toBe(false);
  },
};

export const stLogicalBranchSwitchingSettingOn: Story = {
  name: "Setting on: false still hides the switcher",
  args: { ...args, enableLogicalBranchSwitching: true } as ShaclRendererProps,
  play: async ({ canvasElement }) => {
    await expect(hasSwitcher(canvasElement, "Pip")).resolves.toBe(true);
    await expect(hasSwitcher(canvasElement, "Slow and steady")).resolves.toBe(false);
  },
};
