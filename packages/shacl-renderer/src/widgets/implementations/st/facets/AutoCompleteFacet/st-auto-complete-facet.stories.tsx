import type { StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment } from "@/environment.ts";
import { ex, sh } from "@/helpers/namespaces.ts";
import { getRdfList } from "@/helpers/rdfList.ts";
import type { SubmitResult } from "@/environment.ts";

type Story = StoryObj<ShaclRendererProps>;

export default {
  title: "Specifications/ShapeThing (living document)/Facets/st:AutoCompleteFacet",
  component: ShaclRenderer,
  args: { ...minimalEnvironment, mode: "facet" },
};

let submitResult: SubmitResult | undefined;
const onSubmit = (result: SubmitResult) => {
  submitResult = result;
};

const selectedIn = () => {
  if (!submitResult) throw new Error("onSubmit has not fired yet");
  const listHead = submitResult.dataGraph.getQuads(null, sh("in"))[0]?.object;
  if (!listHead) throw new Error("sh:in has not been written yet");
  return getRdfList(listHead, submitResult.dataGraph).map((term) => term.value);
};

export const stAutoCompleteFacet: Story = {
  name: "Search the values found in the data and pick several",
  args: { ...argsByTestFile("st-auto-complete-facet.ttl", import.meta.url), onSubmit },
  play: async ({ canvasElement }) => {
    submitResult = undefined;
    const canvas = within(canvasElement);
    const input = await canvas.findByRole("combobox");

    // Typing narrows the dropdown to the matching labels.
    await userEvent.type(input, "boo");
    const books = await canvas.findByRole("option", { name: /Books/ });
    expect(canvas.queryByRole("option", { name: /Garden/ })).not.toBeInTheDocument();

    // A pick becomes a chip and sh:in; the dropdown stays open for the next.
    await userEvent.click(books);
    await waitFor(() => expect(selectedIn()).toEqual([ex("Books").value]));
    expect(input).toHaveValue("");
    await userEvent.type(input, "gar{Enter}");
    await waitFor(() => expect(selectedIn()).toEqual([ex("Books").value, ex("Garden").value]));
    // A picked value leaves the dropdown.
    expect(canvas.queryByRole("option", { name: /Books/ })).not.toBeInTheDocument();

    // A chip's remove button drops it again.
    const [removeBooks] = await canvas.findAllByRole("button", { name: "Remove value" });
    await userEvent.click(removeBooks!);
    await waitFor(() => expect(selectedIn()).toEqual([ex("Garden").value]));
  },
};
