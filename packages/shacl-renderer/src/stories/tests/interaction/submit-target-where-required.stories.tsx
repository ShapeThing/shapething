import type { StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { factory } from "@/helpers/factory.ts";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import type { SubmitResult } from "@/environment.ts";

type Story = StoryObj<ShaclRendererProps>;

export default {
  title: "Tests/Interaction/Submitting the edit form",
  component: ShaclRenderer,
};

const args = argsByTestFile("submit-target-where-required.ttl", import.meta.url);

// See submit.stories.tsx's own onSubmit comment for why this is a plain closure, not fn().
let submittedResult: SubmitResult | undefined;
const onSubmit = (result: SubmitResult) => {
  submittedResult = result;
};

// ex:NeedsExtraShape attaches to <#data> purely via sh:targetWhere while ex:kind is "A", and its
// own ex:extraA is required (sh:minCount 1) - a requirement living on a fragment the base shape
// never declares. ValidationContextProvider folds the currently-attached fragments into its
// validation scope, so the unfilled field blocks submission like a required field on the base shape.
export const fragmentRequiredFieldBlocksSubmit: Story = {
  name: "A sh:targetWhere fragment's unfilled required field does not call onSubmit",
  args: { ...args, onSubmit },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    submittedResult = undefined;

    // The fragment is attached (its field is rendered), so its requirement is in scope.
    await canvas.findByRole("textbox", { name: /Extra A/ });

    const submitButton = await canvas.findByRole("button", { name: "Update" }, { timeout: 5000 });
    await userEvent.click(submitButton);

    // The fragment's sh:minCount violation now shows (submit attempts unlock validation display -
    // see usePropertyValidationResults), and onSubmit must never have fired for it.
    await waitFor(() => {
      expect(
        canvasElement.querySelector('.st-validation-message[data-severity="Violation"]'),
      ).toBeTruthy();
    });
    expect(submittedResult).toBeUndefined();
  },
};

export const fragmentRequiredFieldSubmitsOnceFilled: Story = {
  name: "Filling the fragment's required field submits",
  args: { ...args, onSubmit },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    submittedResult = undefined;

    const field = await canvas.findByRole("textbox", { name: /Extra A/ });
    await userEvent.type(field, "hello");

    const submitButton = await canvas.findByRole("button", { name: "Update" }, { timeout: 5000 });
    await userEvent.click(submitButton);

    const result = await waitFor(() => {
      if (!submittedResult) throw new Error("onSubmit has not fired yet");
      return submittedResult;
    });
    expect(
      result.dataGraph
        .getQuads(args.focusNode, factory.namedNode("http://example.org/extraA"))
        .map((quad) => quad.object.value),
    ).toEqual(["hello"]);
  },
};

export const requirementDropsWhenFragmentDetaches: Story = {
  name: "The requirement drops once the fragment no longer matches",
  args: { ...args, onSubmit },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    submittedResult = undefined;

    await canvas.findByRole("textbox", { name: /Extra A/ });

    // Switch ex:kind to "B": ex:NeedsExtraShape stops conforming, so its required ex:extraA field
    // is no longer rendered or required - submitting with it still empty must now succeed.
    const trigger = await waitFor(() => {
      const element = canvasElement.querySelector<HTMLButtonElement>(".st-enum-select__trigger");
      if (!element) throw new Error("Could not find the Kind select's trigger");
      return element;
    });
    await userEvent.click(trigger);
    const listbox = await canvas.findByRole("listbox");
    await userEvent.click(within(listbox).getByRole("option", { name: "B" }));

    await waitFor(() => expect(canvas.queryByRole("textbox", { name: /Extra A/ })).toBeNull());

    const submitButton = await canvas.findByRole("button", { name: "Update" }, { timeout: 5000 });
    await userEvent.click(submitButton);

    await waitFor(() => {
      if (!submittedResult) throw new Error("onSubmit has not fired yet");
    });
  },
};
