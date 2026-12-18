import type { StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import type { RdfStore } from "rdf-stores";
import { expect, userEvent, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { factory } from "@/helpers/factory.ts";

type Story = StoryObj<ShaclRendererProps>;

// Environment.filterGraph: table, calendar and list mode. Narrows the collection to the resources
// a filter shape matches. Facet mode hands its filter shape to onSubmit (its
// SubmitResult.dataGraph); passed on as is, a facet renderer and a table renderer make a faceted
// search with its results - the app itself only moves the graph from one to the other.
export default {
  title: "Environment/filterGraph",
  component: ShaclRenderer,
};

const shapesGraph = `
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
  @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
  @prefix schema: <http://schema.org/> .
  @prefix ex: <http://example.org/> .
  ex:shape a sh:NodeShape ;
    sh:targetClass schema:Product ;
    sh:property ex:name, ex:category, ex:price .
  ex:name sh:name "Name"@en ; sh:path schema:name ; sh:datatype xsd:string ; sh:order 0 .
  ex:category sh:name "Category"@en ; sh:path schema:category ; sh:class ex:Category ; sh:order 1 .
  ex:price sh:name "Price"@en ; sh:path schema:price ; sh:datatype xsd:decimal ; sh:order 2 .
`;

const dataGraph = `
  @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
  @prefix schema: <http://schema.org/> .
  @prefix ex: <http://example.org/> .
  ex:Electronics a ex:Category ; rdfs:label "Electronics"@en .
  ex:Books a ex:Category ; rdfs:label "Books"@en .
  ex:widget a schema:Product ; schema:name "Widget" ; schema:category ex:Electronics ; schema:price 19.99 .
  ex:gadget a schema:Product ; schema:name "Gadget" ; schema:category ex:Electronics ; schema:price 42.50 .
  ex:novel a schema:Product ; schema:name "Novel" ; schema:category ex:Books ; schema:price 12.00 .
`;

const nodeShapes = [factory.namedNode("http://example.org/shape")];

function FacetsWithTable() {
  const [filterGraph, setFilterGraph] = useState<RdfStore>();
  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(12rem, 1fr) 3fr", gap: "2rem" }}>
      <ShaclRenderer
        shapesGraph={shapesGraph}
        dataGraph={dataGraph}
        nodeShapes={nodeShapes}
        mode="facet"
        onSubmit={(result) => setFilterGraph(result.dataGraph)}
      />
      <ShaclRenderer
        shapesGraph={shapesGraph}
        dataGraph={dataGraph}
        nodeShapes={nodeShapes}
        mode="table"
        filterGraph={filterGraph}
      />
    </div>
  );
}

export const facetsNarrowATable: Story = {
  name: "Facet mode's output narrows a table",
  render: () => <FacetsWithTable />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const table = await canvas.findByRole("table", {}, { timeout: 5000 });
    await within(table).findByText("Novel");

    await userEvent.click(await canvas.findByLabelText("Electronics"));
    await within(table).findByText("Gadget");
    await waitFor(() => expect(within(table).queryByText("Novel")).toBeNull());
    expect(within(table).getByText("Widget")).toBeVisible();
  },
};

// filterGraph is an RdfSource like the graph props. This one is Turtle with two filter shapes, so
// filterShape says which one to use. Each is written the way facet mode writes one (see
// facets/filterShape.ts): a value constraint sits in an sh:qualifiedValueShape.
const filterGraph = `
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  @prefix schema: <http://schema.org/> .
  @prefix ex: <http://example.org/> .
  ex:booksOnly a sh:NodeShape ;
    sh:property [
      sh:path schema:category ;
      sh:qualifiedValueShape [ sh:in ( ex:Books ) ] ;
      sh:qualifiedMinCount 1
    ] .
  ex:electronicsOnly a sh:NodeShape ;
    sh:property [
      sh:path schema:category ;
      sh:qualifiedValueShape [ sh:in ( ex:Electronics ) ] ;
      sh:qualifiedMinCount 1
    ] .
`;

export const filterShapeInAFilterGraph: Story = {
  name: "filterShape picks a shape from a Turtle filterGraph",
  args: {
    shapesGraph,
    dataGraph,
    nodeShapes,
    mode: "table",
    filterGraph,
    filterShape: factory.namedNode("http://example.org/booksOnly"),
  },
  play: async ({ canvasElement }) => {
    const table = await within(canvasElement).findByRole("table", {}, { timeout: 5000 });
    await within(table).findByText("Novel");
    expect(within(table).queryByText("Widget")).toBeNull();
    expect(within(table).queryByText("Gadget")).toBeNull();
  },
};

// Without filterShape, a filterGraph with two top-level shapes is an error rather than a guess.
export const twoShapesWithoutFilterShape: Story = {
  name: "Two shapes and no filterShape is an error",
  args: { shapesGraph, dataGraph, nodeShapes, mode: "table", filterGraph },
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText(/set filterShape/, {}, { timeout: 5000 });
    expect(within(canvasElement).queryByRole("table")).toBeNull();
  },
};

// In facet mode filterGraph is the filter to open on (see modes/facet/index.tsx): the facets render
// with its constraint already applied, the way a filter shape read back from storage reopens.
const booksOnlyFilter = `
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  @prefix schema: <http://schema.org/> .
  @prefix ex: <http://example.org/> .
  ex:storedFilter a sh:NodeShape ;
    sh:property [
      sh:path schema:category ;
      sh:qualifiedValueShape [ sh:in ( ex:Books ) ] ;
      sh:qualifiedMinCount 1
    ] .
`;

export const facetOpensOnARestoredFilter: Story = {
  name: "A filterGraph seeds facet mode with its constraint applied",
  args: { shapesGraph, dataGraph, nodeShapes, mode: "facet", filterGraph: booksOnlyFilter },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const books = await canvas.findByLabelText("Books", {}, { timeout: 5000 });
    await waitFor(() => expect(books).toBeChecked());
    expect(canvas.getByLabelText("Electronics")).not.toBeChecked();
  },
};
