import type { StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import type { RdfStore } from "rdf-stores";
import { expect, userEvent, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { factory } from "@/helpers/factory.ts";

type Story = StoryObj<ShaclRendererProps>;

// Environment.filterShape: table mode only. Narrows the table to the resources a facet filter
// shape matches. Facet mode hands that shape to onSubmit (its SubmitResult.dataGraph); passed on
// as is, a facet renderer and a table renderer make a faceted search with its results - the app
// itself only moves the shape from one to the other.
export default {
  title: "Environment/filterShape",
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
  const [filterShape, setFilterShape] = useState<RdfStore>();
  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(12rem, 1fr) 3fr", gap: "2rem" }}>
      <ShaclRenderer
        shapesGraph={shapesGraph}
        dataGraph={dataGraph}
        nodeShapes={nodeShapes}
        mode="facet"
        onSubmit={(result) => setFilterShape(result.dataGraph)}
      />
      <ShaclRenderer
        shapesGraph={shapesGraph}
        dataGraph={dataGraph}
        nodeShapes={nodeShapes}
        mode="table"
        filterShape={filterShape}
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
