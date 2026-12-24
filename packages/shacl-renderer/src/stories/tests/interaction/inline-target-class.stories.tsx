import type { Quad_Subject } from "@rdfjs/types";
import type { StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import type { SubmitResult } from "@/environment.ts";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { ex, rdf, schema } from "@/helpers/namespaces.ts";
import { getRdfList } from "@/helpers/rdfList.ts";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";

type Story = StoryObj<ShaclRendererProps>;

let submitResult: SubmitResult | undefined;

export default {
  title: "Tests/Interaction/Inline target class",
  component: ShaclRenderer,
  args: {
    ...argsByTestFile("inline-target-class.ttl", import.meta.url),
    enableUndoRedo: true,
    onSubmit: (result: SubmitResult) => {
      submitResult = result;
    },
  },
};

const submit = async (canvasElement: HTMLElement) => {
  submitResult = undefined;
  await userEvent.click(within(canvasElement).getByRole("button", { name: "Update" }));
  await waitFor(() => expect(submitResult).toBeDefined());
  return submitResult!;
};

export const newInlineValuesGetTheirClass: Story = {
  name: "A value made inline gets the class its shape targets",
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(await canvas.findByRole("textbox", { name: /Name/ }), "Ada");
    await userEvent.tab();
    await userEvent.type(await canvas.findByRole("textbox", { name: /Heading/ }), "Departure");
    await userEvent.tab();

    const { dataGraph, focusNode } = await submit(canvasElement);
    const typesOf = (node: Quad_Subject) =>
      dataGraph.getQuads(node, rdf("type")).map((quad) => quad.object.value);

    const [author] = dataGraph.getQuads(focusNode, schema("author"));
    expect(typesOf(author.object as Quad_Subject)).toEqual([schema("Person").value]);

    const [head] = dataGraph.getQuads(focusNode, ex("chapters"));
    const chapters = getRdfList(head.object, dataGraph);
    expect(chapters).toHaveLength(1);
    expect(typesOf(chapters[0] as Quad_Subject)).toEqual([schema("Chapter").value]);
  },
};

export const untouchedInlineValuesGetNoClass: Story = {
  name: "An empty inline value writes no class",
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole("textbox", { name: /Name/ });
    const { dataGraph } = await submit(canvasElement);
    expect(dataGraph.getQuads(null, rdf("type"), schema("Person"))).toHaveLength(0);
    expect(dataGraph.getQuads(null, rdf("type"), schema("Chapter"))).toHaveLength(0);
  },
};
