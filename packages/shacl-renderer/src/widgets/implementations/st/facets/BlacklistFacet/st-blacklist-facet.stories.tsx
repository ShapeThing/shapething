import type { Quad_Subject } from "@rdfjs/types";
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
  title: "Specifications/ShapeThing (living document)/Facets/st:BlacklistFacet",
  component: ShaclRenderer,
  args: { ...minimalEnvironment, mode: "facet" },
};

let submitResult: SubmitResult | undefined;
const onSubmit = (result: SubmitResult) => {
  submitResult = result;
};

const excluded = () => {
  const store = submitResult?.dataGraph;
  const negated = store?.getQuads(null, sh("not"))[0]?.object;
  const listHead = negated && store?.getQuads(negated as Quad_Subject, sh("in"))[0]?.object;
  return store && listHead ? getRdfList(listHead, store).map((term) => term.value) : [];
};

export const stBlacklistFacet: Story = {
  name: "Leave out what has one of the picked values",
  args: { ...argsByTestFile("st-blacklist-facet.ttl", import.meta.url), onSubmit },
  play: async ({ canvasElement }) => {
    submitResult = undefined;
    const canvas = within(canvasElement);
    const input = await canvas.findByRole("combobox");

    await userEvent.type(input, "boo");
    await userEvent.click(await canvas.findByRole("option", { name: /Books/ }));
    await waitFor(() => expect(excluded()).toEqual([ex("Books").value]));
    await userEvent.type(input, "gar{Enter}");
    await waitFor(() => expect(excluded()).toEqual([ex("Books").value, ex("Garden").value]));

    // An excluded value is struck through.
    expect(getComputedStyle(await canvas.findByText("Books")).textDecorationLine).toBe(
      "line-through",
    );

    const [removeBooks] = await canvas.findAllByRole("button", { name: "Remove value" });
    await userEvent.click(removeBooks!);
    await waitFor(() => expect(excluded()).toEqual([ex("Garden").value]));
  },
};
