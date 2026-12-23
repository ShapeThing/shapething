import type { StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { ex } from "@/helpers/namespaces.ts";
import type { SubmitResult } from "@/environment.ts";

type Story = StoryObj<ShaclRendererProps>;

export default {
  title: "Tests/Interaction/Member shape list default value",
  component: ShaclRenderer,
  args: argsByTestFile("member-shape-list-default-value.ttl", import.meta.url),
};

const onSubmit = fn<(result: SubmitResult) => void>();

// A new item gets its shape's sh:defaultValue, both the empty item a list starts with (once filled
// in) and one added with "Add item" - so its required checkbox doesn't have to be touched first.
export const newItemsGetDefaults: Story = {
  name: "New items start out with their sh:defaultValue",
  args: { onSubmit },
  play: async ({ canvasElement }) => {
    onSubmit.mockClear();
    const canvas = within(canvasElement);
    await userEvent.type(await canvas.findByRole("textbox", { name: /Instruction/ }), "Mix");
    await userEvent.tab();
    const add = canvasElement.querySelector<HTMLButtonElement>(".st-member-shape-list__add")!;
    await waitFor(() => expect(add).toBeEnabled());
    await userEvent.click(add);
    await waitFor(() =>
      expect(canvas.getAllByRole("textbox", { name: /Instruction/ })).toHaveLength(2),
    );

    await userEvent.click(canvas.getByRole("button", { name: /Create|Update/ }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const { dataGraph } = onSubmit.mock.calls[0][0];
    const values = dataGraph.getQuads(null, ex("optional")).map((quad) => quad.object.value);
    expect(values).toEqual(["false", "false"]);
  },
};
