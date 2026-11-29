import type { StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { factory } from "@/helpers/factory.ts";

type Story = StoryObj<ShaclRendererProps>;

// Table mode sorts by a column when its header is clicked: ascending, descending, then unsorted
// again. The sort runs as SPARQL ORDER BY on the source; resources without a value in that column
// come last in either direction.
export default {
  title: "Tests/Table",
  component: ShaclRenderer,
};

const shapesGraph = `
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
  @prefix schema: <http://schema.org/> .
  @prefix ex: <http://example.org/> .
  ex:shape a sh:NodeShape ;
    sh:targetClass schema:Person ;
    sh:property ex:name, ex:birthDate .
  ex:name sh:name "Name"@en ; sh:path schema:name ; sh:datatype xsd:string ; sh:order 0 .
  ex:birthDate sh:name "Birthday"@en ; sh:path schema:birthDate ; sh:datatype xsd:date ; sh:order 1 .
`;

const dataGraph = `
  @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
  @prefix schema: <http://schema.org/> .
  @prefix ex: <http://example.org/> .
  ex:a a schema:Person ; schema:name "Anna" ; schema:birthDate "1990-05-01"^^xsd:date .
  ex:b a schema:Person ; schema:name "Bram" ; schema:birthDate "1985-11-20"^^xsd:date .
  ex:c a schema:Person ; schema:name "Cor" .
  ex:d a schema:Person ; schema:name "Dewi" ; schema:birthDate "2001-02-14"^^xsd:date .
`;

const namesInOrder = (table: HTMLElement) =>
  within(table)
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell")[0].textContent);

export const sortByColumn: Story = {
  name: "Clicking a header sorts ascending, descending, then not at all",
  args: {
    shapesGraph,
    dataGraph,
    nodeShapes: [factory.namedNode("http://example.org/shape")],
    mode: "table",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const table = await canvas.findByRole("table", {}, { timeout: 5000 });
    await within(table).findByText("Anna");
    expect(namesInOrder(table)).toEqual(["Anna", "Bram", "Cor", "Dewi"]);

    const birthday = within(table).getByRole("button", { name: "Birthday" });
    await userEvent.click(birthday);
    await waitFor(() => expect(namesInOrder(table)).toEqual(["Bram", "Anna", "Dewi", "Cor"]));
    expect(within(table).getByRole("columnheader", { name: "Birthday" })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );

    await userEvent.click(birthday);
    await waitFor(() => expect(namesInOrder(table)).toEqual(["Dewi", "Anna", "Bram", "Cor"]));

    await userEvent.click(birthday);
    await waitFor(() => expect(namesInOrder(table)).toEqual(["Anna", "Bram", "Cor", "Dewi"]));
    expect(within(table).getByRole("columnheader", { name: "Birthday" })).not.toHaveAttribute(
      "aria-sort",
    );
  },
};

export const href: Story = {
  name: "A column with st:href links its values to the href on the row",
  args: {
    shapesGraph: `
      @prefix sh: <http://www.w3.org/ns/shacl#> .
      @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
      @prefix st: <http://shapething.com/> .
      @prefix schema: <http://schema.org/> .
      @prefix ex: <http://example.org/> .
      ex:shape a sh:NodeShape ;
        sh:targetClass schema:Person ;
        sh:property [
          sh:name "Name"@en ; sh:path schema:name ; sh:datatype xsd:string ; st:href schema:url
        ] .
    `,
    dataGraph: `
      @prefix schema: <http://schema.org/> .
      @prefix ex: <http://example.org/> .
      ex:a a schema:Person ; schema:name "Anna" ; schema:url </people/anna> .
      ex:b a schema:Person ; schema:name "Bram" .
    `,
    nodeShapes: [factory.namedNode("http://example.org/shape")],
    mode: "table",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const anna = await canvas.findByRole("link", { name: "Anna" }, { timeout: 5000 });
    expect(anna.getAttribute("href")).toMatch(/\/people\/anna$/);
    // No href on the row, no link.
    expect(canvas.getByText("Bram").closest("a")).toBeNull();
  },
};
