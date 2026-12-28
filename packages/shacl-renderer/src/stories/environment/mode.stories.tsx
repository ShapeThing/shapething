import type { StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { factory } from "@/helpers/factory.ts";

type Story = StoryObj<ShaclRendererProps>;

// Environment.mode: which render tree ShaclRenderer mounts - modes/edit, modes/view or
// modes/facet/index.tsx (see render.tsx's own mode switch). "edit" renders an editable form,
// "view" the same data read-only, and "facet" has no single focusNode at all - it discovers every
// facetable root shape in shapesGraph instead (see resolution/targets.ts's facetableRootShapes)
// and renders one facet widget per property. "table" has no single focusNode either: it lists
// every target of nodeShapes as a row of a table (see modes/table/index.tsx). "calendar" shows
// those targets as events in a calendar, by their st:StartDateRole (see modes/calendar/index.tsx).
// "list" shows them as a list, each item as view mode shows it with those same shapes (see
// modes/list/index.tsx).
export default {
  title: "Environment/mode",
  component: ShaclRenderer,
};

const shapesGraph = `
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
  @prefix schema: <http://schema.org/> .
  @prefix ex: <http://example.org/> .
  ex:shape a sh:NodeShape ;
    sh:targetClass schema:Person ;
    sh:property [ sh:name "Name"@en ; sh:path schema:name ; sh:datatype xsd:string ] .
`;
const dataGraph = `
  @prefix schema: <http://schema.org/> .
  @prefix ex: <http://example.org/> .
  ex:data a schema:Person ; schema:name "Hendrik" .
`;

const baseArgs = {
  shapesGraph,
  dataGraph,
  nodeShapes: [factory.namedNode("http://example.org/shape")],
  focusNode: factory.namedNode("http://example.org/data"),
};

export const editMode: Story = {
  name: '"edit" (the default): renders an editable form',
  args: { ...baseArgs, mode: "edit" } as ShaclRendererProps,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const input = await canvas.findByDisplayValue("Hendrik", {}, { timeout: 5000 });
    expect(input.tagName).toBe("INPUT");
    expect(canvas.getByRole("button", { name: "Update" })).toBeVisible();
  },
};

export const editModeTypedOnly: Story = {
  name: '"edit" with a focus node that only has its rdf:type: still a new resource, so "Create"',
  args: {
    ...baseArgs,
    mode: "edit",
    dataGraph: `
      @prefix schema: <http://schema.org/> .
      @prefix ex: <http://example.org/> .
      ex:data a schema:Person .
    `,
  } as ShaclRendererProps,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    expect(await canvas.findByRole("button", { name: "Create" }, { timeout: 5000 })).toBeVisible();
    expect(canvas.queryByRole("button", { name: "Update" })).toBeNull();
  },
};

export const viewMode: Story = {
  name: '"view": renders the same data read-only, no inputs or submit button',
  args: { ...baseArgs, mode: "view" } as ShaclRendererProps,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("Hendrik", {}, { timeout: 5000 });
    expect(canvas.queryAllByRole("textbox")).toHaveLength(0);
    expect(canvas.queryByRole("button", { name: "Update" })).toBeNull();
  },
};

export const facetMode: Story = {
  name: '"facet": no single focusNode - discovers every facetable root shape and renders one facet per property',
  args: { ...baseArgs, mode: "facet" } as ShaclRendererProps,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // Same schema:name property, now rendered as a facet input (TextSearchFacet, the default
    // scoring winner for a plain string with no st:facet of its own) rather than an editor bound
    // to the one instance's own value - facet mode has no focusNode, so it never shows "Hendrik".
    const facetInput = await canvas.findByLabelText("Name", {}, { timeout: 5000 });
    expect(facetInput).toBeVisible();
    expect(canvas.queryByDisplayValue("Hendrik")).toBeNull();
  },
};

export const tableMode: Story = {
  name: '"table": no single focusNode - every target of nodeShapes as a row, every property as a column',
  args: {
    ...baseArgs,
    dataGraph: `${dataGraph}
      ex:other a schema:Person ; schema:name "Mies" .`,
    mode: "table",
  } as ShaclRendererProps,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const table = await canvas.findByRole("table", {}, { timeout: 5000 });
    expect(within(table).getByRole("columnheader", { name: "Name" })).toBeVisible();
    await within(table).findByText("Hendrik");
    expect(within(table).getByText("Mies")).toBeVisible();
    // Read-only, like view mode.
    expect(canvas.queryAllByRole("textbox")).toHaveLength(0);
  },
};

export const calendarMode: Story = {
  name: '"calendar": no single focusNode - every target of nodeShapes as an event, by its st:StartDateRole',
  args: {
    shapesGraph: `
      @prefix sh: <http://www.w3.org/ns/shacl#> .
      @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
      @prefix st: <http://shapething.com/> .
      @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
      @prefix schema: <http://schema.org/> .
      @prefix ex: <http://example.org/> .
      ex:shape a sh:NodeShape ;
        sh:targetClass schema:Event ;
        sh:property [ sh:path schema:name ; shui:propertyRole shui:LabelRole ] ,
          [ sh:path schema:startDate ; sh:datatype xsd:date ; shui:propertyRole st:StartDateRole ] .
    `,
    dataGraph: `
      @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
      @prefix schema: <http://schema.org/> .
      @prefix ex: <http://example.org/> .
      ex:picnic a schema:Event ; schema:name "Picnic in the park" ;
        schema:startDate "2026-07-11"^^xsd:date .
    `,
    nodeShapes: [factory.namedNode("http://example.org/shape")],
    mode: "calendar",
    calendarDate: "2026-07-01",
  } as ShaclRendererProps,
  parameters: { maxWidth: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("link", { name: "Picnic in the park" }, { timeout: 5000 });
    expect(canvas.getByRole("heading", { name: "July 2026" })).toBeVisible();
  },
};

export const listMode: Story = {
  name: '"list": no single focusNode - every target of nodeShapes as an item, shown with those shapes',
  args: {
    ...baseArgs,
    dataGraph: `${dataGraph}
      ex:other a schema:Person ; schema:name "Mies" .`,
    mode: "list",
  } as ShaclRendererProps,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const list = await canvas.findByRole("list", {}, { timeout: 5000 });
    await within(list).findByText("Mies");
    // Sorted by what the items show.
    const items = within(list).getAllByRole("listitem", { name: undefined });
    expect(items.map((item) => item.querySelector(".st-list__teaser")?.textContent)).toEqual([
      "NameHendrik",
      "NameMies",
    ]);
    // Read-only, like view mode.
    expect(canvas.queryAllByRole("textbox")).toHaveLength(0);
  },
};

export const triplesMode: Story = {
  name: '"triples": no focusNode or shapes needed - every triple of dataGraph, to edit',
  args: { shapesGraph: "", dataGraph, mode: "triples" } as ShaclRendererProps,
  parameters: { maxWidth: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    expect(await canvas.findByDisplayValue("Hendrik", {}, { timeout: 5000 })).toBeEnabled();
  },
};
