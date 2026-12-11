import type { StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { parseRdf } from "@/helpers/rdf.ts";
import { sparqlEndpointFetch } from "@/facets/testing/sparqlEndpointShim.ts";
import { factory } from "@/helpers/factory.ts";

type Story = StoryObj<ShaclRendererProps>;

// Environment.dataEndpoint: queried instead of the local dataGraph by facet mode (every value,
// count and bound), by table mode (rows, order and cells) and for sh:values node expressions - here
// the local dataGraph is deliberately empty, so everything shown must have come from the endpoint.
// The "endpoint" is window.fetch patched to answer SPARQL protocol requests for ENDPOINT from
// `data` below (facets/testing/sparqlEndpointShim.ts) - the same HTTP round trip a real one gets.
export default {
  title: "Environment/dataEndpoint",
  component: ShaclRenderer,
};

const ENDPOINT = "https://data-endpoint.test/sparql";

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

const data = `
  @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
  @prefix schema: <http://schema.org/> .
  @prefix ex: <http://example.org/> .
  ex:Electronics a ex:Category ; rdfs:label "Electronics"@en .
  ex:Books a ex:Category ; rdfs:label "Books"@en .
  ex:widget a schema:Product ; schema:category ex:Electronics ; schema:price 19.99 .
  ex:gadget a schema:Product ; schema:category ex:Electronics ; schema:price 42.50 .
  ex:novel a schema:Product ; schema:category ex:Books ; schema:price 12.00 .
`;

let endpointFetch: ReturnType<typeof sparqlEndpointFetch> | undefined;

export const facetsFromAnEndpoint: Story = {
  name: "Options, counts and bounds all come from the SPARQL endpoint",
  args: {
    shapesGraph,
    // Empty on purpose - everything the facets show comes from ENDPOINT.
    dataGraph: "@prefix ex: <http://example.org/> .",
    mode: "facet",
    dataEndpoint: ENDPOINT,
    enableFacetOptionCounts: true,
  },
  beforeEach: async () => {
    endpointFetch = sparqlEndpointFetch(await parseRdf(data, "text/turtle"));
    const shim = endpointFetch;
    const originalFetch = window.fetch;
    window.fetch = (input, init) => {
      const url = input instanceof Request ? input.url : input.toString();
      return url.startsWith(ENDPOINT) ? shim(input, init) : originalFetch(input, init);
    };
    return () => {
      window.fetch = originalFetch;
    };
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

    // Picking a category narrows the price facet's own match count - computed by the endpoint.
    await userEvent.click(canvas.getByLabelText("Electronics 2"));
    await userEvent.type(minPrice, "15");
    await within(priceContainer).findByText("2");

    // Every facet query went out as one aggregate query, not triple-pattern fragments.
    expect(endpointFetch!.requests.some((query) => /COUNT\(DISTINCT \?this\)/.test(query))).toBe(
      true,
    );
    expect(endpointFetch!.requests.some((query) => /MIN\(\?value\)/.test(query))).toBe(true);
  },
};

export const tableFromAnEndpoint: Story = {
  name: "Table mode: the rows, their order and their cells all come from the SPARQL endpoint",
  args: {
    shapesGraph,
    // Empty on purpose - every row and cell comes from ENDPOINT.
    dataGraph: "@prefix ex: <http://example.org/> .",
    nodeShapes: [factory.namedNode("http://example.org/shape")],
    mode: "table",
    dataEndpoint: ENDPOINT,
  },
  beforeEach: facetsFromAnEndpoint.beforeEach,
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
    expect(endpointFetch!.requests.some((query) => /ORDER BY/.test(query))).toBe(true);
    expect(endpointFetch!.requests.some((query) => /CONSTRUCT/.test(query))).toBe(true);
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

export const nodeExpressionsFromAnEndpoint: Story = {
  name: "View mode: sh:values node expressions are evaluated on the SPARQL endpoint",
  args: {
    shapesGraph: categoryShapesGraph,
    // Empty on purpose - the derived values can only come from ENDPOINT.
    dataGraph: "@prefix ex: <http://example.org/> .",
    nodeShapes: [factory.namedNode("http://example.org/categoryShape")],
    focusNode: factory.namedNode("http://example.org/Electronics"),
    mode: "view",
    dataEndpoint: ENDPOINT,
  },
  beforeEach: facetsFromAnEndpoint.beforeEach,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.findByText("2", undefined, { timeout: 5000 })).resolves.toBeVisible();
    await expect(canvas.findByText("19.99")).resolves.toBeVisible();
    // Each expression went out as one query, its aggregate included.
    expect(endpointFetch!.requests.some((query) => /COUNT\(/.test(query))).toBe(true);
    expect(endpointFetch!.requests.some((query) => /MIN\(/.test(query))).toBe(true);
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

export const derivedTableColumnFromAnEndpoint: Story = {
  name: "Table mode: a sh:values column is one query for the whole page",
  args: {
    shapesGraph: productTableShapesGraph,
    // Empty on purpose - every row and cell comes from ENDPOINT.
    dataGraph: "@prefix ex: <http://example.org/> .",
    nodeShapes: [factory.namedNode("http://example.org/productTableShape")],
    mode: "table",
    dataEndpoint: ENDPOINT,
  },
  beforeEach: facetsFromAnEndpoint.beforeEach,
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
    // Every row's value came from one query, its focus nodes in one VALUES block.
    expect(
      endpointFetch!.requests.filter((query) => /VALUES \?focusNode/.test(query)),
    ).toHaveLength(1);
  },
};
