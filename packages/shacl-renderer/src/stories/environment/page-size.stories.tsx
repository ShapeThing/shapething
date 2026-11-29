import type { StoryObj } from "@storybook/react-vite";
import { expect, userEvent, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { factory } from "@/helpers/factory.ts";

type Story = StoryObj<ShaclRendererProps>;

// Environment.pageSize: table mode only. How many rows one page shows (25 by default). With more
// resources than that, a pager appears below the table; each page is its own LIMIT/OFFSET query on
// the source, so the table never holds more than the page it shows.
export default {
  title: "Environment/pageSize",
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

// Without a sort the rows are in the order of their IRIs: ex:p1 to ex:p5.
const dataGraph = `
  @prefix schema: <http://schema.org/> .
  @prefix ex: <http://example.org/> .
  ex:p1 a schema:Person ; schema:name "Anna" .
  ex:p2 a schema:Person ; schema:name "Bram" .
  ex:p3 a schema:Person ; schema:name "Cor" .
  ex:p4 a schema:Person ; schema:name "Dewi" .
  ex:p5 a schema:Person ; schema:name "Eva" .
`;

// Fluent wraps each number in Unicode isolation marks; the range reads without them.
const range = (canvasElement: HTMLElement) =>
  canvasElement.querySelector(".st-table-mode__range")?.textContent?.replace(/[\u2068\u2069]/g, "");

export const pageSize: Story = {
  name: "Two rows per page, the pager walks through all five",
  args: {
    shapesGraph,
    dataGraph,
    nodeShapes: [factory.namedNode("http://example.org/shape")],
    mode: "table",
    pageSize: 2,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("Anna", {}, { timeout: 5000 });
    expect(canvas.getByText("Bram")).toBeVisible();
    expect(canvas.queryByText("Cor")).toBeNull();
    expect(range(canvasElement)).toBe("1–2 of 5");
    expect(canvas.getByRole("button", { name: "Previous" })).toBeDisabled();

    await userEvent.click(canvas.getByRole("button", { name: "Next" }));
    await canvas.findByText("Cor");
    expect(canvas.queryByText("Anna")).toBeNull();

    await userEvent.click(canvas.getByRole("button", { name: "Next" }));
    await canvas.findByText("Eva");
    expect(range(canvasElement)).toBe("5–5 of 5");
    expect(canvas.getByRole("button", { name: "Next" })).toBeDisabled();
  },
};
