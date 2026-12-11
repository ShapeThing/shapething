import type { StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { factory } from "@/helpers/factory.ts";
import { fixtureUrl } from "@/helpers/argsByTestFile.ts";

type Story = StoryObj<ShaclRendererProps>;

// Environment.dataEndpoint: queried instead of the local dataGraph by facet mode (every value,
// count and bound), by table mode (rows, order and cells) and for sh:values node expressions that
// read beyond the loaded resource - here the local dataGraph is (nearly) empty, so everything
// shown came through dataEndpoint. A node expression that reads only the loaded resource's own
// data is evaluated locally first (nodeExpressionsFallBackToTheDataEndpoint).
// dataEndpoint is an RdfSource: here a Turtle file, loaded once and queried locally. A URL ending
// in /sparql is queried as a SPARQL endpoint instead, each query sent whole - see the
// "RdfSource: SPARQL endpoints" stories, and the unit tests that check what an endpoint receives
// (facets/facetQueries.test.ts, nodeExpressions/nodeExpressions.test.ts).
export default {
  title: "Environment/dataEndpoint",
  component: ShaclRenderer,
};

const DATA = fixtureUrl("data-endpoint.ttl", import.meta.url);

const shapesGraph = `
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
  @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
  @prefix schema: <http://schema.org/> .
  @prefix ex: <http://example.org/> .
  ex:shape a sh:NodeShape ;
    sh:targetClass schema:Product ;
    sh:property [ sh:name "Category"@en ; sh:path schema:category ; sh:class ex:Category ] ,
      [ sh:name "Price"@en ; sh:path schema:price ; sh:datatype xsd:decimal ] .
`;

export const facetsFromDataEndpoint: Story = {
  name: "Options, counts and bounds all come from dataEndpoint",
  args: {
    shapesGraph,
    // Empty on purpose - everything the facets show comes from DATA.
    dataGraph: "@prefix ex: <http://example.org/> .",
    mode: "facet",
    dataEndpoint: DATA,
    enableFacetOptionCounts: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Options with their counts and labels, none of which exist in the (empty) local dataGraph.
    await canvas.findByLabelText("Electronics 2", undefined, { timeout: 5000 });
    await canvas.findByLabelText("Books 1");

    // The price range's bounds come from a MIN/MAX query.
    const priceContainer = (await canvas.findByText("Price")).closest(
      ".st-form-element",
    ) as HTMLElement;
    const [minPrice] = within(priceContainer).getAllByRole("spinbutton") as HTMLInputElement[];
    await waitFor(() => expect(minPrice).toHaveAttribute("placeholder", "12"));

    // Picking a category narrows the price facet's own match count - computed on dataEndpoint.
    await userEvent.click(canvas.getByLabelText("Electronics 2"));
    await userEvent.type(minPrice, "15");
    await within(priceContainer).findByText("2");
  },
};

export const tableFromDataEndpoint: Story = {
  name: "Table mode: the rows, their order and their cells all come from dataEndpoint",
  args: {
    shapesGraph,
    // Empty on purpose - every row and cell comes from DATA.
    dataGraph: "@prefix ex: <http://example.org/> .",
    nodeShapes: [factory.namedNode("http://example.org/shape")],
    mode: "table",
    dataEndpoint: DATA,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const table = await canvas.findByRole("table", {}, { timeout: 5000 });

    // The category's label is one hop from the row, fetched with the page's own triples.
    await within(table).findAllByText("Electronics");
    expect(within(table).getByText("Books")).toBeVisible();

    await userEvent.click(within(table).getByRole("button", { name: "Price" }));
    await waitFor(() =>
      expect(
        within(table)
          .getAllByRole("row")
          .slice(1)
          .map((row) => within(row).getAllByRole("cell")[0].textContent),
      ).toEqual(["Books", "Electronics", "Electronics"]),
    );
  },
};

const categoryShapesGraph = `
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  @prefix shnex: <http://www.w3.org/ns/shacl-node-expr#> .
  @prefix schema: <http://schema.org/> .
  @prefix ex: <http://example.org/> .
  ex:categoryShape a sh:NodeShape ;
    sh:targetClass ex:Category ;
    sh:property [
      sh:name "Products"@en ;
      sh:path ex:productCount ;
      sh:values [ shnex:count [ shnex:pathValues [ sh:inversePath schema:category ] ] ] ;
    ] , [
      sh:name "Cheapest"@en ;
      sh:path ex:cheapest ;
      sh:values [ shnex:min [ shnex:pathValues ( [ sh:inversePath schema:category ] schema:price ) ] ] ;
    ] .
`;

export const nodeExpressionsOnDataEndpoint: Story = {
  name: "View mode: sh:values node expressions are evaluated on dataEndpoint",
  args: {
    shapesGraph: categoryShapesGraph,
    // Empty on purpose - the derived values can only come from DATA.
    dataGraph: "@prefix ex: <http://example.org/> .",
    nodeShapes: [factory.namedNode("http://example.org/categoryShape")],
    focusNode: factory.namedNode("http://example.org/Electronics"),
    mode: "view",
    dataEndpoint: DATA,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.findByText("2", undefined, { timeout: 5000 })).resolves.toBeVisible();
    await expect(canvas.findByText("19.99")).resolves.toBeVisible();
  },
};

const productTableShapesGraph = `
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  @prefix shnex: <http://www.w3.org/ns/shacl-node-expr#> .
  @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
  @prefix schema: <http://schema.org/> .
  @prefix ex: <http://example.org/> .
  ex:productTableShape a sh:NodeShape ;
    sh:targetClass schema:Product ;
    sh:property [ sh:name "Price"@en ; sh:path schema:price ; sh:datatype xsd:decimal ; sh:order 1 ] ,
      [
        sh:name "In its category"@en ;
        sh:path ex:inCategory ;
        sh:order 2 ;
        sh:values [ shnex:count [ shnex:pathValues ( schema:category [ sh:inversePath schema:category ] ) ] ] ;
      ] .
`;

export const derivedTableColumnFromDataEndpoint: Story = {
  name: "Table mode: a sh:values column is one query for the whole page",
  args: {
    shapesGraph: productTableShapesGraph,
    // Empty on purpose - every row and cell comes from DATA.
    dataGraph: "@prefix ex: <http://example.org/> .",
    nodeShapes: [factory.namedNode("http://example.org/productTableShape")],
    mode: "table",
    dataEndpoint: DATA,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const table = await canvas.findByRole("table", {}, { timeout: 5000 });
    // Two products are Electronics, one is a book: each row shows how many share its category.
    await waitFor(() =>
      expect(
        within(table)
          .getAllByRole("row")
          .slice(1)
          .map((row) => within(row).getAllByRole("cell")[1].textContent)
          .sort(),
      ).toEqual(["1", "2", "2"]),
    );
  },
};

const categoryWithAliasesShapesGraph = `
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  @prefix shnex: <http://www.w3.org/ns/shacl-node-expr#> .
  @prefix schema: <http://schema.org/> .
  @prefix ex: <http://example.org/> .
  ex:categoryShape a sh:NodeShape ;
    sh:targetClass ex:Category ;
    sh:property [
      sh:name "Aliases"@en ;
      sh:path ex:aliasCount ;
      sh:values [ shnex:count [ shnex:pathValues ex:alias ] ] ;
    ] , [
      sh:name "Products"@en ;
      sh:path ex:productCount ;
      sh:values [ shnex:count [ shnex:pathValues [ sh:inversePath schema:category ] ] ] ;
    ] .
`;

export const nodeExpressionsFallBackToTheDataEndpoint: Story = {
  name: "View mode: sh:values reads the loaded resource first, dataEndpoint only for the rest",
  args: {
    shapesGraph: categoryWithAliasesShapesGraph,
    // The loaded resource, with aliases DATA doesn't have (yet): counting them needs only
    // the resource's own triples, so they are counted here. Counting its products needs triples of
    // other resources, so that falls back to DATA.
    dataGraph: `
      @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
      @prefix ex: <http://example.org/> .
      ex:Electronics a ex:Category ; rdfs:label "Electronics"@en ;
        ex:alias "Gadgets"@en, "Devices"@en, "Tech"@en .
    `,
    nodeShapes: [factory.namedNode("http://example.org/categoryShape")],
    focusNode: factory.namedNode("http://example.org/Electronics"),
    mode: "view",
    dataEndpoint: DATA,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.findByText("3", undefined, { timeout: 5000 })).resolves.toBeVisible();
    await expect(canvas.findByText("2", undefined, { timeout: 5000 })).resolves.toBeVisible();
  },
};
