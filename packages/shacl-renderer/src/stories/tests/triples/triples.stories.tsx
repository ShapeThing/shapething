import type { StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";

type Story = StoryObj<ShaclRendererProps>;

// Triples mode shows the data graph itself: every triple is a row, also those of things without a
// type or a shape. An object has the editor a form would have for it, a triple that is also in
// readOnlyGraph only shows.
export default {
  title: "Tests/Triples",
  component: ShaclRenderer,
};

const prefixes = `
  @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
  @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
  @prefix schema: <http://schema.org/> .
  @prefix ex: <http://example.org/> .
`;

const dataGraph = `${prefixes}
  ex:soup rdfs:label "Soup"@en, "Soep"@nl ; schema:dateCreated "2025-03-01"^^xsd:date ;
    schema:author [ rdfs:label "Mies" ] .
  ex:bread a schema:Recipe ; rdfs:label "Bread"@en ; schema:isRelatedTo ex:soup .
`;

const removeButtons = (canvasElement: HTMLElement) =>
  within(canvasElement).findAllByRole("button", { name: "Remove triple" }, { timeout: 5000 });

export const editing: Story = {
  name: "Edits, removes and adds triples, each submitted by itself",
  args: { shapesGraph: "", dataGraph, mode: "triples", onSubmit: fn() },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    expect(await removeButtons(canvasElement)).toHaveLength(8);

    const bread = await canvas.findByDisplayValue("Bread");
    await userEvent.clear(bread);
    await userEvent.type(bread, "Rye bread");
    await userEvent.tab();
    expect(await canvas.findByDisplayValue("Rye bread")).toBeVisible();

    await userEvent.type(canvas.getByRole("searchbox"), "rdfs:label soep");
    await waitFor(async () => expect(await removeButtons(canvasElement)).toHaveLength(1));
    await userEvent.click((await removeButtons(canvasElement))[0]);
    await userEvent.clear(canvas.getByRole("searchbox"));
    await waitFor(async () => expect(await removeButtons(canvasElement)).toHaveLength(7));

    await userEvent.click(canvas.getByRole("button", { name: "Add triple" }));
    const fields = () =>
      canvasElement.querySelectorAll<HTMLInputElement>(
        ".st-triples-mode__draft .st-property-object__widget input",
      );
    await waitFor(() => expect(fields()).toHaveLength(2));
    await userEvent.type(fields()[0], "ex:cake");
    await userEvent.type(fields()[1], "rdfs:comment");
    await userEvent.tab();
    const draft = canvasElement.querySelector<HTMLElement>(".st-triples-mode__draft")!;
    const object = await waitFor(() => {
      const field = draft.querySelector<HTMLInputElement>("td:last-child :is(input, textarea)");
      expect(field).not.toBeNull();
      return field!;
    });
    await userEvent.type(object, "Sweet");
    await userEvent.click(within(draft).getByRole("button", { name: "Add" }));
    await waitFor(async () => expect(await removeButtons(canvasElement)).toHaveLength(8));

    // Undo is an edit too.
    await userEvent.keyboard("{Control>}z{/Control}");
    await waitFor(async () => expect(await removeButtons(canvasElement)).toHaveLength(7));

    const values = (quads: { object: { value: string } }[]) =>
      quads.map(({ object }) => object.value);
    const { calls } = (args.onSubmit as ReturnType<typeof fn>).mock;
    expect(
      calls.map(([{ additions, deletions }]) => [values(additions), values(deletions)]),
    ).toEqual([
      [["Rye bread"], ["Bread"]],
      [[], ["Soep"]],
      [["Sweet"], []],
      [[], ["Sweet"]],
    ]);
    expect(canvas.queryByRole("button", { name: "Update" })).toBeNull();
  },
};

export const readOnly: Story = {
  name: "A triple in readOnlyGraph shows, and can't be edited or removed",
  args: {
    shapesGraph: "",
    dataGraph,
    readOnlyGraph: `${prefixes} ex:bread rdfs:label "Bread"@en .`,
    mode: "triples",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("Bread", {}, { timeout: 5000 });
    expect(canvas.queryByDisplayValue("Bread")).toBeNull();
    expect(
      (await removeButtons(canvasElement)).filter((button) => button.matches(":disabled")),
    ).toHaveLength(1);
    expect(await canvas.findByDisplayValue("Soup")).toBeEnabled();
  },
};
