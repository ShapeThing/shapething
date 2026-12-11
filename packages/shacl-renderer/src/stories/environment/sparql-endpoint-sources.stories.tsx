import type { StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { parseRdf } from "@/helpers/rdf.ts";
import { sparqlEndpointFetch } from "@/facets/testing/sparqlEndpointShim.ts";
import { factory } from "@/helpers/factory.ts";
import { sparqlEndpoint } from "@/types/RdfSource.ts";

type Story = StoryObj<ShaclRendererProps>;

// A SPARQL endpoint as an RdfSource (types/RdfSource.ts): a URL whose path ends in /sparql, made
// with sparqlEndpoint().
// - With the SPARQL Protocol's default-graph-uri, as any graph prop, that named graph is loaded
//   whole - here the shapes and the staff each come from their own graph.
// - Without one, as dataGraph, the focus node's description is fetched (by
//   @shapething/resource-fetcher, guided by the shapes): the resource and its blank nodes, not the
//   rest of the endpoint.
// - As dataEndpoint, default-graph-uri scopes every query to that graph.
// The "endpoint" is window.fetch patched to answer SPARQL protocol requests for ENDPOINT from
// `dataset` below (facets/testing/sparqlEndpointShim.ts) - the same HTTP round trip a real one gets.
export default {
  title: "Environment/RdfSource: SPARQL endpoints",
  component: ShaclRenderer,
};

const ENDPOINT = sparqlEndpoint("https://bakery.test/sparql");
const SHAPES_GRAPH = "http://example.org/graphs/shapes";
const STAFF_GRAPH = "http://example.org/graphs/staff";
const graph = (iri: string) =>
  sparqlEndpoint(`${ENDPOINT.href}?default-graph-uri=${encodeURIComponent(iri)}`);

// Made-up example data: a bakery's shapes and staff, each in a named graph of one endpoint.
const dataset = `
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
  @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
  @prefix ex: <http://example.org/> .
  <${SHAPES_GRAPH}> {
    ex:BakerShape a sh:NodeShape ;
      sh:targetClass ex:Baker ;
      sh:property [ sh:name "Name"@en ; sh:path ex:name ; sh:order 1 ] ,
        [ sh:name "Speciality"@en ; sh:path ex:speciality ; sh:order 2 ] ,
        [ sh:name "Address"@en ; sh:path ex:address ; sh:nodeKind sh:BlankNode ;
          shui:editor shui:DetailsEditor ; shui:viewer shui:DetailsViewer ;
          sh:node ex:AddressShape ; sh:order 3 ] .
    ex:AddressShape a sh:NodeShape ;
      sh:property [ sh:name "City"@en ; sh:path ex:city ] .
    ex:StaffShape a sh:NodeShape ;
      sh:targetClass ex:Baker ;
      sh:property [ sh:name "Speciality"@en ; sh:path ex:speciality ] .
  }
  <${STAFF_GRAPH}> {
    ex:mira a ex:Baker ; ex:name "Mira" ; ex:speciality "Sourdough" ;
      ex:address [ ex:city "Ollerby" ] .
    ex:tobi a ex:Baker ; ex:name "Tobi" ; ex:speciality "Croissants" .
  }
`;

let endpointFetch: ReturnType<typeof sparqlEndpointFetch> | undefined;

const serveEndpoint = async () => {
  endpointFetch = sparqlEndpointFetch(await parseRdf(dataset, "application/trig"));
  const shim = endpointFetch;
  const originalFetch = window.fetch;
  window.fetch = (input, init) => {
    const url = input instanceof Request ? input.url : input.toString();
    return url.startsWith(ENDPOINT.href) ? shim(input, init) : originalFetch(input, init);
  };
  return () => {
    window.fetch = originalFetch;
  };
};

export const namedGraphsAsShapesAndData: Story = {
  name: "With default-graph-uri: the shapes and the data are each a named graph, loaded whole",
  args: {
    shapesGraph: graph(SHAPES_GRAPH),
    dataGraph: graph(STAFF_GRAPH),
    nodeShapes: [factory.namedNode("http://example.org/BakerShape")],
    focusNode: factory.namedNode("http://example.org/mira"),
    mode: "view",
  },
  beforeEach: serveEndpoint,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.findByText("Mira", undefined, { timeout: 5000 })).resolves.toBeVisible();
    await expect(canvas.findByText("Ollerby")).resolves.toBeVisible();
    // A named graph is loaded with CONSTRUCTs only (one per graph, and the Turtle panel's own
    // copies), never queried resource by resource.
    expect(endpointFetch!.requests.length).toBeGreaterThan(0);
    expect(endpointFetch!.requests.every((query) => query.startsWith("CONSTRUCT"))).toBe(true);
  },
};

export const focusNodeFromAnEndpoint: Story = {
  name: "Without a graph, as dataGraph: the focus node's description is fetched",
  args: {
    shapesGraph: graph(SHAPES_GRAPH),
    dataGraph: ENDPOINT,
    focusNode: factory.namedNode("http://example.org/mira"),
    mode: "edit",
  },
  beforeEach: serveEndpoint,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // Its own values and its blank-node address, whole.
    await expect(
      canvas.findByDisplayValue("Mira", undefined, { timeout: 5000 }),
    ).resolves.toBeVisible();
    await expect(canvas.findByDisplayValue("Ollerby")).resolves.toBeVisible();
    // The shapes that target it were found by the rdf:type the endpoint holds for it.
    expect(endpointFetch!.requests.some((query) => /\?type/.test(query))).toBe(true);
    // Only this resource was fetched: no query asked for Tobi.
    expect(endpointFetch!.requests.some((query) => query.includes("example.org/tobi"))).toBe(false);
  },
};

export const dataEndpointScopedToAGraph: Story = {
  name: "As dataEndpoint, default-graph-uri scopes every query to that graph",
  args: {
    shapesGraph: graph(SHAPES_GRAPH),
    dataGraph: "@prefix ex: <http://example.org/> .",
    nodeShapes: [factory.namedNode("http://example.org/StaffShape")],
    mode: "table",
    dataEndpoint: graph(STAFF_GRAPH),
  },
  beforeEach: serveEndpoint,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.findByText("Sourdough", undefined, { timeout: 5000 }),
    ).resolves.toBeVisible();
    await expect(canvas.findByText("Croissants")).resolves.toBeVisible();
  },
};
