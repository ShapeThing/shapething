import type { StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { factory } from "@/helpers/factory.ts";

type Story = StoryObj<ShaclRendererProps>;

// Environment.onDirtyChange: told when the form starts and stops holding changes that submitting
// would save - e.g. to ask before closing a form with unsaved changes.
export default {
  title: "Environment/onDirtyChange",
  component: ShaclRenderer,
};

const shapesGraph = `
  @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
  @prefix schema: <http://schema.org/> .
  @prefix ex: <http://example.org/> .
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  ex:PersonShape a sh:NodeShape ;
    sh:targetClass schema:Person ;
    sh:property [
      sh:name "Name"@en ;
      sh:path schema:name ;
      sh:datatype xsd:string ;
      sh:maxCount 1 ;
    ] ;
    sh:property [
      sh:name "Country"@en ;
      sh:path schema:nationality ;
      sh:datatype xsd:string ;
      sh:defaultValue "Wakanda" ;
      sh:maxCount 1 ;
    ] .
`;
const dataGraph = `
  @prefix schema: <http://schema.org/> .
  <http://example.org/people/alice> a schema:Person ;
    schema:name "Alice" ; schema:nationality "Genovia" .
`;

let calls: boolean[] = [];
const onDirtyChange = (dirty: boolean) => calls.push(dirty);

const baseArgs = {
  shapesGraph,
  dataGraph,
  nodeShapes: [factory.namedNode("http://example.org/PersonShape")],
  onDirtyChange,
};

export const changeAndBack: Story = {
  name: "Dirty after a change, clean again once it is undone",
  args: {
    ...baseArgs,
    focusNode: factory.namedNode("http://example.org/people/alice"),
  } as ShaclRendererProps,
  play: async ({ canvasElement }) => {
    calls = [];
    const canvas = within(canvasElement);
    const input = await canvas.findByDisplayValue("Alice", {}, { timeout: 5000 });
    expect(calls).toEqual([]);

    await userEvent.type(input, "x");
    // A typed value is written when its field is left.
    await userEvent.tab();
    await waitFor(() => expect(calls).toEqual([true]));

    await userEvent.clear(input);
    await userEvent.type(input, "Alice");
    await userEvent.tab();
    await waitFor(() => expect(calls).toEqual([true, false]));
  },
};

export const newResource: Story = {
  name: "A new resource's own defaults aren't a change",
  args: {
    ...baseArgs,
    focusNode: factory.namedNode("http://example.org/people/new"),
  } as ShaclRendererProps,
  play: async ({ canvasElement }) => {
    calls = [];
    const canvas = within(canvasElement);
    await canvas.findByDisplayValue("Wakanda", {}, { timeout: 5000 });
    const name = canvas.getByLabelText("Name");
    expect(calls).toEqual([]);

    await userEvent.type(name, "Bob");
    await userEvent.tab();
    await waitFor(() => expect(calls).toEqual([true]));
  },
};
