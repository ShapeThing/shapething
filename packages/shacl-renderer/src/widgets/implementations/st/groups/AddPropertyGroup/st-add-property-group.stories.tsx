import type { StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment } from "@/environment.ts";

type Story = StoryObj<ShaclRendererProps>;

// st:AddPropertyGroup is a ShapeThing-original group widget: as a shape's st:missingPropertiesGroup
// (with enableMissingShapesGeneration) it holds the properties no shape declares, and adds new ones.
export default {
  title: "Specifications/ShapeThing (living document)/Groups/st:AddPropertyGroup",
  component: ShaclRenderer,
  args: minimalEnvironment,
};

const args = {
  ...argsByTestFile("st-add-property-group.ttl", import.meta.url),
  enableMissingShapesGeneration: true,
} as ShaclRendererProps;

export const stAddPropertyGroup: Story = {
  name: "An empty group that adds a property no shape declares, and drops it again without values",
  args,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);

    // Shown while it is still empty - the button is the point of it.
    expect(await canvas.findByDisplayValue("Marit")).toBeInTheDocument();
    const group = await canvas.findByRole("group", { name: "More about this person" });
    await userEvent.click(within(group).getByRole("button", { name: "Add a property" }));

    const dialog = await body.findByRole("dialog", { name: "Add a property" });
    const modal = within(dialog);
    const predicate = await modal.findByRole("combobox", { name: "Predicate" });
    await userEvent.type(predicate, "http://schema.org/jobTitle");

    // Text is the type to start with; its best editor is a text field.
    expect(modal.getByRole("button", { name: "Type" })).toHaveTextContent("Text");
    const value = await modal.findByRole("textbox", { name: "Value" });
    await userEvent.type(value, "Baker");
    await userEvent.click(modal.getByRole("button", { name: "Save" }));

    // The new predicate gets a generated property shape in this group, with its own field.
    await waitFor(() => expect(dialog).not.toBeVisible());
    const jobTitle = await within(group).findByDisplayValue("Baker", {}, { timeout: 5000 });
    expect(jobTitle).toBeVisible();

    // Removing its last value removes the generated property shape again, and with it the field.
    await userEvent.click(within(group).getByRole("button", { name: "Remove value" }));
    await waitFor(() => expect(within(group).queryByText("Job Title")).not.toBeInTheDocument(), {
      timeout: 5000,
    });
    expect(within(group).getByRole("button", { name: "Add a property" })).toBeVisible();
  },
};

export const stAddPropertyGroupView: Story = {
  name: "View mode: no button, and an empty group is left out",
  args: { ...args, mode: "view" } as ShaclRendererProps,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    expect(await canvas.findByText("Marit")).toBeInTheDocument();
    expect(canvas.queryByText("More about this person")).not.toBeInTheDocument();
    expect(canvas.queryByRole("button", { name: "Add a property" })).not.toBeInTheDocument();
  },
};
